import type { ChatClient } from "./chat";

/** One inbound WhatsApp message, flattened to what the bot needs. */
export interface WhatsAppMessage {
  from: string;
  name?: string;
  text: string;
  mediaId?: string;
  mediaKind?: "image" | "audio" | "document" | "video";
  mediaMime?: string;
  mediaName?: string;
}

interface WhatsAppPayload {
  entry?: {
    changes?: {
      value?: {
        contacts?: { profile?: { name?: string }; wa_id?: string }[];
        messages?: {
          from?: string;
          type?: string;
          text?: { body?: string };
          image?: { id?: string; mime_type?: string; caption?: string };
          audio?: { id?: string; mime_type?: string };
          document?: { id?: string; mime_type?: string; filename?: string; caption?: string };
          video?: { id?: string; mime_type?: string; caption?: string };
        }[];
      };
    }[];
  }[];
}

/** Reads the first user message of a Cloud API webhook payload. */
export function readWhatsApp(payload: WhatsAppPayload | null): WhatsAppMessage | null {
  const value = payload?.entry?.[0]?.changes?.[0]?.value;
  const message = value?.messages?.[0];
  const from = message?.from;
  if (!message || !from) return null;
  const name = value?.contacts?.[0]?.profile?.name;
  const base = { from, name };
  switch (message.type) {
    case "text":
      return message.text?.body ? { ...base, text: message.text.body } : null;
    case "image":
      return message.image?.id
        ? { ...base, text: message.image.caption ?? "", mediaId: message.image.id, mediaKind: "image", mediaMime: message.image.mime_type }
        : null;
    case "audio":
      return message.audio?.id
        ? { ...base, text: "", mediaId: message.audio.id, mediaKind: "audio", mediaMime: message.audio.mime_type }
        : null;
    case "document":
      return message.document?.id
        ? {
            ...base,
            text: message.document.caption ?? "",
            mediaId: message.document.id,
            mediaKind: "document",
            mediaMime: message.document.mime_type,
            mediaName: message.document.filename,
          }
        : null;
    case "video":
      return message.video?.id
        ? { ...base, text: message.video.caption ?? "", mediaId: message.video.id, mediaKind: "video", mediaMime: message.video.mime_type }
        : null;
    default:
      return null;
  }
}

/** Downloads an inbound file: two hops, media id then the signed URL. */
export async function downloadWhatsAppMedia(token: string, mediaId: string): Promise<Uint8Array | null> {
  try {
    const info = await fetch(`https://graph.facebook.com/v21.0/${mediaId}`, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (!info.ok) return null;
    const data = (await info.json()) as { url?: string };
    if (!data.url) return null;
    const file = await fetch(data.url, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(30_000),
    });
    if (!file.ok) return null;
    return new Uint8Array(await file.arrayBuffer());
  } catch {
    return null;
  }
}

/** Sends replies through the WhatsApp Cloud API with the same methods Telegram has. */
export class WhatsAppClient implements ChatClient {
  constructor(
    private readonly token: string,
    private readonly phoneNumberId: string,
  ) {}

  private async post(body: Record<string, unknown>): Promise<{ message_id?: string } | null> {
    try {
      const response = await fetch(`https://graph.facebook.com/v21.0/${this.phoneNumberId}/messages`, {
        method: "POST",
        headers: { authorization: `Bearer ${this.token}`, "content-type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", ...body }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) {
        const desc = await response.text().catch(() => "");
        console.log(JSON.stringify({ event: "whatsapp_error", status: response.status, desc: desc.slice(0, 180) }));
        return null;
      }
      const data = (await response.json()) as { messages?: { id?: string }[] };
      return { message_id: data.messages?.[0]?.id };
    } catch {
      return null;
    }
  }

  /** Uploads bytes as media and returns the media id the send call needs. */
  private async upload(bytes: Uint8Array, mime: string, name: string): Promise<string | null> {
    try {
      const form = new FormData();
      form.append("messaging_product", "whatsapp");
      form.append("type", mime);
      const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      form.append("file", new Blob([buffer], { type: mime }), name);
      const response = await fetch(`https://graph.facebook.com/v21.0/${this.phoneNumberId}/media`, {
        method: "POST",
        headers: { authorization: `Bearer ${this.token}` },
        body: form,
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) {
        const desc = await response.text().catch(() => "");
        console.log(JSON.stringify({ event: "whatsapp_error", method: "upload", status: response.status, desc: desc.slice(0, 180) }));
        return null;
      }
      const data = (await response.json()) as { id?: string };
      return data.id ?? null;
    } catch {
      return null;
    }
  }

  async sendChatAction(): Promise<void> {
    // WhatsApp has no typing indicator on Cloud API.
  }

  async sendMessage(chatId: number, text: string): Promise<number | undefined> {
    const result = await this.post({ to: String(chatId), type: "text", text: { body: text.slice(0, 4000) } });
    return result?.message_id ? 1 : undefined;
  }

  async editMessageText(): Promise<void> {
    // WhatsApp messages cannot be edited.
  }

  async sendPhoto(chatId: number, photo: Uint8Array, caption?: string): Promise<boolean> {
    const id = await this.upload(photo, "image/jpeg", "image.jpg");
    if (!id) return false;
    const result = await this.post({
      to: String(chatId),
      type: "image",
      image: { id, caption: caption?.slice(0, 900) },
    });
    if (result) console.log(JSON.stringify({ event: "whatsapp_photo_sent", messageId: result.message_id ?? "" }));
    return result !== null;
  }

  async sendVoice(chatId: number, audio: Uint8Array): Promise<boolean> {
    const id = await this.upload(audio, "audio/mpeg", "answer.mp3");
    if (!id) return false;
    const result = await this.post({ to: String(chatId), type: "audio", audio: { id } });
    return result !== null;
  }

  async sendVideoByUrl(chatId: number, url: string, caption?: string): Promise<boolean> {
    const result = await this.post({
      to: String(chatId),
      type: "video",
      video: { link: url, caption: caption?.slice(0, 900) },
    });
    return result !== null;
  }

  async sendVideoFile(chatId: number, video: Uint8Array, caption?: string): Promise<boolean> {
    const id = await this.upload(video, "video/mp4", "video.mp4");
    if (!id) return false;
    const result = await this.post({ to: String(chatId), type: "video", video: { id, caption: caption?.slice(0, 900) } });
    return result !== null;
  }
}
