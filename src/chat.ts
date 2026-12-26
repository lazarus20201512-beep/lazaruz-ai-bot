/** What the reply paths need from a chat service; Telegram and WhatsApp both provide it. */
export interface ChatClient {
  sendChatAction(chatId: number): Promise<void>;
  sendMessage(chatId: number, text: string): Promise<number | undefined>;
  editMessageText(chatId: number, messageId: number, text: string): Promise<void>;
  sendPhoto(chatId: number, photo: Uint8Array, caption?: string): Promise<boolean>;
  sendVoice(chatId: number, audio: Uint8Array, caption?: string): Promise<boolean>;
  sendVideoByUrl(chatId: number, url: string, caption?: string): Promise<boolean>;
  sendVideoFile(chatId: number, video: Uint8Array, caption?: string): Promise<boolean>;
}
