/** Largest text Telegram accepts in one message. */
export const MAX_MESSAGE_LENGTH = 4096;

/** Escapes text for Telegram's HTML parse mode. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Splits text into chunks, preferring line breaks, then spaces, never inside a surrogate pair. */
export function splitMessage(text: string, limit: number = MAX_MESSAGE_LENGTH): string[] {
  const chunks: string[] = [];
  let rest = text;
  while (rest.length > limit) {
    const window = rest.slice(0, limit + 1);
    let cut = window.lastIndexOf("\n");
    if (cut < limit / 2) cut = window.lastIndexOf(" ");
    if (cut < limit / 2) {
      cut = limit;
      const last = rest.charCodeAt(cut - 1);
      if (last >= 0xd800 && last <= 0xdbff) cut -= 1;
    }
    chunks.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

/** Minimal Bot API client; all text is split first and escaped second. */
export class TelegramClient {
  constructor(private readonly token: string) {}

  /** Sends text as one or more messages and returns the first message ID. */
  async sendMessage(chatId: number, text: string): Promise<number | undefined> {
    let firstId: number | undefined;
    for (const chunk of splitMessage(text)) {
      const result = (await this.call("sendMessage", {
        chat_id: chatId,
        text: escapeHtml(chunk),
        parse_mode: "HTML",
      })) as { message_id?: number } | undefined;
      firstId ??= result?.message_id;
    }
    return firstId;
  }

  /** Uploads an image as a photo. Returns false when Telegram refuses it. */
  async sendPhoto(chatId: number, photo: Uint8Array, caption?: string): Promise<boolean> {
    const form = new FormData();
    form.append("chat_id", String(chatId));
    if (caption) {
      form.append("caption", escapeHtml(caption.slice(0, 900)));
      form.append("parse_mode", "HTML");
    }
    const buffer = photo.buffer.slice(photo.byteOffset, photo.byteOffset + photo.byteLength) as ArrayBuffer;
    form.append("photo", new Blob([buffer], { type: "image/jpeg" }), "image.jpg");
    try {
      const response = await fetch(`https://api.telegram.org/bot${this.token}/sendPhoto`, {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(25_000),
      });
      if (!response.ok) {
        const desc = await response.text().catch(() => "");
        console.log(JSON.stringify({ event: "telegram_error", method: "sendPhoto", status: response.status, desc: desc.slice(0, 200) }));
        return false;
      }
      const body = (await response.json().catch(() => null)) as { result?: { message_id?: number } } | null;
      console.log(JSON.stringify({ event: "photo_sent", messageId: body?.result?.message_id ?? 0, bytes: photo.length }));
      return true;
    } catch {
      console.log(JSON.stringify({ event: "telegram_error", method: "sendPhoto", status: 0 }));
      return false;
    }
  }

  /** Uploads an audio clip as a voice message. Returns false when Telegram refuses it. */
  async sendVoice(chatId: number, audio: Uint8Array, caption?: string): Promise<boolean> {
    const form = new FormData();
    form.append("chat_id", String(chatId));
    if (caption) {
      form.append("caption", escapeHtml(caption.slice(0, 900)));
      form.append("parse_mode", "HTML");
    }
    const buffer = audio.buffer.slice(audio.byteOffset, audio.byteOffset + audio.byteLength) as ArrayBuffer;
    form.append("voice", new Blob([buffer], { type: "audio/mpeg" }), "answer.mp3");
    try {
      const response = await fetch(`https://api.telegram.org/bot${this.token}/sendVoice`, {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(25_000),
      });
      if (!response.ok) {
        const desc = await response.text().catch(() => "");
        console.log(JSON.stringify({ event: "telegram_error", method: "sendVoice", status: response.status, desc: desc.slice(0, 200) }));
        return false;
      }
      const body = (await response.json().catch(() => null)) as { result?: { message_id?: number } } | null;
      console.log(JSON.stringify({ event: "voice_sent", messageId: body?.result?.message_id ?? 0, bytes: audio.length }));
      return true;
    } catch {
      console.log(JSON.stringify({ event: "telegram_error", method: "sendVoice", status: 0 }));
      return false;
    }
  }

  /** Sends a video Telegram fetches itself from a URL (works up to 20 MB). */
  async sendVideoByUrl(chatId: number, url: string, caption?: string): Promise<boolean> {
    // Telegram downloads the file itself, so this call needs a longer wait than a plain message.
    try {
      const response = await fetch(`https://api.telegram.org/bot${this.token}/sendVideo`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          video: url,
          caption: caption ? escapeHtml(caption.slice(0, 900)) : undefined,
          parse_mode: "HTML",
        }),
        signal: AbortSignal.timeout(90_000),
      });
      if (!response.ok) {
        const desc = await response.text().catch(() => "");
        console.log(JSON.stringify({ event: "telegram_error", method: "sendVideoUrl", status: response.status, desc: desc.slice(0, 200) }));
        return false;
      }
      const body = (await response.json().catch(() => null)) as { result?: { message_id?: number } } | null;
      console.log(JSON.stringify({ event: "video_sent", via: "url", messageId: body?.result?.message_id ?? 0 }));
      return true;
    } catch (error) {
      const kind = error instanceof Error ? error.name : "unknown";
      console.log(JSON.stringify({ event: "telegram_error", method: "sendVideoUrl", status: 0, kind }));
      return false;
    }
  }

  /** Uploads a video file the bot already holds (works up to 50 MB). */
  async sendVideoFile(chatId: number, video: Uint8Array, caption?: string): Promise<boolean> {
    const form = new FormData();
    form.append("chat_id", String(chatId));
    if (caption) {
      form.append("caption", escapeHtml(caption.slice(0, 900)));
      form.append("parse_mode", "HTML");
    }
    const buffer = video.buffer.slice(video.byteOffset, video.byteOffset + video.byteLength) as ArrayBuffer;
    form.append("video", new Blob([buffer], { type: "video/mp4" }), "video.mp4");
    try {
      const response = await fetch(`https://api.telegram.org/bot${this.token}/sendVideo`, {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(120_000),
      });
      if (!response.ok) {
        const desc = await response.text().catch(() => "");
        console.log(JSON.stringify({ event: "telegram_error", method: "sendVideoUpload", status: response.status, desc: desc.slice(0, 200) }));
        return false;
      }
      const body = (await response.json().catch(() => null)) as { result?: { message_id?: number } } | null;
      console.log(JSON.stringify({ event: "video_sent", via: "upload", messageId: body?.result?.message_id ?? 0, bytes: video.length }));
      return true;
    } catch {
      return false;
    }
  }

  /** Replaces a message with the first chunk and sends the remaining chunks after it. */
  async editMessageText(chatId: number, messageId: number, text: string): Promise<void> {
    const [first, ...others] = splitMessage(text);
    if (first === undefined) return;
    await this.call("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: escapeHtml(first),
      parse_mode: "HTML",
    });
    for (const chunk of others) await this.sendMessage(chatId, chunk);
  }

  /** Shows the typing indicator. */
  async sendChatAction(chatId: number): Promise<void> {
    await this.call("sendChatAction", { chat_id: chatId, action: "typing" });
  }

  /** Registers the webhook with its secret token. */
  async setWebhook(url: string, secretToken: string): Promise<void> {
    await this.call("setWebhook", {
      url,
      secret_token: secretToken,
      allowed_updates: ["message"],
      drop_pending_updates: true,
    });
  }

  private async call(method: string, body: Record<string, unknown>): Promise<unknown> {
    const response = await fetch(`https://api.telegram.org/bot${this.token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      console.log(JSON.stringify({ event: "telegram_error", method, status: response.status }));
      throw new Error(`telegram ${method} failed with ${response.status}`);
    }
    return ((await response.json()) as { result?: unknown }).result;
  }
}
