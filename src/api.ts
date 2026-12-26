import type { ChatClient } from "./chat";

/** Collects the bot's answers instead of sending them to a chat service. */
export class CaptureClient implements ChatClient {
  readonly texts: string[] = [];
  readonly photos: { bytes: Uint8Array; caption?: string }[] = [];
  readonly voices: Uint8Array[] = [];
  readonly videos: string[] = [];

  async sendChatAction(): Promise<void> {}

  async sendMessage(_chatId: number, text: string): Promise<number | undefined> {
    this.texts.push(text);
    return this.texts.length;
  }

  async editMessageText(_chatId: number, _messageId: number, text: string): Promise<void> {
    // The placeholder is replaced in place; the app only needs the final text.
    if (this.texts.length > 0) this.texts[this.texts.length - 1] = text;
    else this.texts.push(text);
  }

  async sendPhoto(_chatId: number, photo: Uint8Array, caption?: string): Promise<boolean> {
    this.photos.push({ bytes: photo, caption });
    return true;
  }

  async sendVoice(_chatId: number, audio: Uint8Array): Promise<boolean> {
    this.voices.push(audio);
    return true;
  }

  async sendVideoByUrl(_chatId: number, url: string): Promise<boolean> {
    this.videos.push(url);
    return true;
  }

  async sendVideoFile(_chatId: number, video: Uint8Array): Promise<boolean> {
    this.videos.push(`bytes:${video.length}`);
    return true;
  }

  /** The reply as the app consumes it. */
  toJson(): { text: string; images: { base64: string; caption?: string }[]; audio: string[] } {
    return {
      text: this.texts.filter(Boolean).join("\n\n").trim(),
      images: this.photos.map((photo) => ({ base64: toBase64(photo.bytes), caption: photo.caption })),
      audio: this.voices.map((voice) => toBase64(voice)),
    };
  }
}

/** Base64 without the chunk overflow that spread on a huge buffer causes. */
export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}
