import type { AiBinding } from "./models/workersai";

/** Largest photo accepted from Telegram, in bytes. */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
/** Largest document accepted from Telegram, in bytes. */
export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;
/** Longest text file body kept from a document. */
export const MAX_TEXT_CHARS = 12_000;

const FILE_TIMEOUT_MS = 15_000;

/** Downloads a Telegram file by its file id. Returns null when it cannot be fetched. */
export async function downloadTelegramFile(token: string, fileId: string): Promise<Uint8Array | null> {
  try {
    const info = await fetch(`https://api.telegram.org/bot${token}/getFile`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ file_id: fileId }),
      signal: AbortSignal.timeout(8000),
    });
    if (!info.ok) return null;
    const path = ((await info.json()) as { result?: { file_path?: string } }).result?.file_path;
    if (!path) return null;
    const file = await fetch(`https://api.telegram.org/file/bot${token}/${path}`, {
      signal: AbortSignal.timeout(FILE_TIMEOUT_MS),
    });
    if (!file.ok) return null;
    return new Uint8Array(await file.arrayBuffer());
  } catch {
    return null;
  }
}

/** Base64 encodes bytes in chunks, so large files do not overflow the argument list. */
export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

/** Decodes base64 produced by an image model. */
export function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

const IMAGE_VERBS = /(?:ارسم|ارسمل|ارسملّي|ارسملي|صمم|صممل|صمملي|اعمل|اعملي|اصنع|اصنعي|اصنعلي|سوي|سوّي|ولّد|ولد|خليك|draw|paint|generate|create|make|design)/i;
const IMAGE_NOUNS = /(?:صورة|صوره|صور|رسمة|رسمه|لوجو|شعار|بوستر|خلفية|ايقونة|أيقونة|image|picture|photo|logo|poster|illustration|wallpaper|icon)/i;
const IMAGE_WISHES = /(?:عايز|عاوز|محتاج|أريد|اريد|ممكن|ممكنلي|عايزة|اعمليلي|هاتلي|want|need|can you|could you|please make)/i;

/**
 * Recognises an image request and returns the prompt to draw.
 * `/image a cat` always works; otherwise a drawing verb must sit next to an image noun.
 */
export function imagePrompt(text: string): string | null {
  const trimmed = text.trim();
  const command = trimmed.match(/^\/image(?:@\w+)?\s+([\s\S]+)$/i);
  if (command?.[1]) return command[1].trim().slice(0, 800);
  if (!IMAGE_NOUNS.test(trimmed)) return null;
  if (IMAGE_VERBS.test(trimmed)) return trimmed.slice(0, 800);
  // A wish plus an image noun also asks for a drawing ("عايز صورة قطة"), as long as it names a subject.
  if (!IMAGE_WISHES.test(trimmed)) return null;
  const subject = trimmed
    .replace(IMAGE_WISHES, " ")
    .replace(IMAGE_NOUNS, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  return subject.length >= 3 ? trimmed.slice(0, 800) : null;
  return trimmed.slice(0, 800);
}

/** Whether a document can be read by the model. */
export function documentKind(mimeType: string | undefined, name: string | undefined): "pdf" | "text" | "none" {
  const mime = (mimeType ?? "").toLowerCase();
  const lower = (name ?? "").toLowerCase();
  if (mime === "application/pdf" || lower.endsWith(".pdf")) return "pdf";
  if (mime.startsWith("text/") || mime === "application/json" || lower.endsWith(".txt") || lower.endsWith(".md") || lower.endsWith(".csv")) {
    return "text";
  }
  return "none";
}

/**
 * Turns a short request into a prompt an image model can use: it names the subject,
 * then adds the lighting, composition and style the request left out.
 */
export function enhancePrompt(request: string): string {
  const clean = request.trim().replace(/\s+/g, " ").slice(0, 500);
  if (/3d|ثلاثي/i.test(clean)) {
    return `${clean}. Stylized 3D render, soft studio lighting, depth of field, glossy materials, clean background, no text, no watermark.`;
  }
  if (/لوجو|شعار|ايقون|أيقون|logo|icon/i.test(clean)) {
    return `${clean}. Clean vector logo, simple bold shapes, flat colors, centered, plain background, high contrast, no text, no watermark.`;
  }
  if (/كاريكاتير|انيمي|أنيمي|anime|cartoon|رسم|illustration/i.test(clean)) {
    return `${clean}. Detailed illustration, expressive characters, clean linework, vibrant colors, balanced composition, no text, no watermark.`;
  }
  return `${clean}. Photorealistic, sharp focus, natural lighting, balanced composition, rich detail, 4k, no text, no watermark.`;
}

/** Largest voice note accepted, in bytes. */
export const MAX_VOICE_BYTES = 8 * 1024 * 1024;

/** Transcribes speech with Workers AI whisper. Returns null when the model cannot run. */
export async function transcribe(ai: AiBinding, model: string, bytes: Uint8Array): Promise<string | null> {
  try {
    const encoded = (await ai.run(model, { audio: toBase64(bytes) })) as { text?: string } | null;
    const text = encoded?.text?.trim();
    if (text) return text;
  } catch {
    // The binding also accepts raw bytes; try that before giving up.
  }
  try {
    const raw = (await ai.run(model, { audio: Array.from(bytes) })) as { text?: string } | null;
    return raw?.text?.trim() || null;
  } catch {
    return null;
  }
}

/** Renders speech with Workers AI text to speech. Returns null when the model cannot run. */
export async function speak(
  ai: AiBinding,
  model: string,
  text: string,
  lang: string,
): Promise<Uint8Array | null> {
  try {
    // Deepgram's Aura models take `text`; MyShell's MeloTTS took `prompt`.
    const payload = /deepgram|aura/i.test(model)
      ? { text: text.slice(0, 600) }
      : { prompt: text.slice(0, 600), lang };
    const result = (await ai.run(model, payload)) as unknown;
    // The binding answers with base64 in `audio` on some models and raw bytes on others.
    if (result instanceof ArrayBuffer) return new Uint8Array(result);
    if (result instanceof Uint8Array) return result;
    const streamable = result as { arrayBuffer?: () => Promise<ArrayBuffer>; getReader?: () => ReadableStreamDefaultReader<Uint8Array> } | null;
    if (typeof streamable?.arrayBuffer === "function") return new Uint8Array(await streamable.arrayBuffer());
    if (typeof streamable?.getReader === "function") {
      const reader = streamable.getReader();
      const chunks: Uint8Array[] = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) chunks.push(value);
      }
      const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
      const joined = new Uint8Array(total);
      let at = 0;
      for (const chunk of chunks) {
        joined.set(chunk, at);
        at += chunk.length;
      }
      return joined.length > 0 ? joined : null;
    }
    const boxed = result as { audio?: unknown } | null;
    if (typeof boxed?.audio === "string") return fromBase64(boxed.audio);
    if (boxed?.audio instanceof ArrayBuffer) return new Uint8Array(boxed.audio);
    if (boxed?.audio instanceof Uint8Array) return boxed.audio;
    const keys = result && typeof result === "object" ? Object.keys(result as object).slice(0, 6).join(",") : typeof result;
    console.log(JSON.stringify({ event: "tts_empty", model, keys }));
    return null;
  } catch (error) {
    const kind = error instanceof Error ? error.message.slice(0, 120) : "unknown";
    console.log(JSON.stringify({ event: "tts_error", model, kind }));
    return null;
  }
}

/** Whether the user asked to hear the answer. */
export function wantsVoice(text: string): boolean {
  return /(?:بصوت|صوتك|صوتها|رسالة صوتية|voice note|voice message|speak|say it out loud|بصوتك)/i.test(text);
}

/** Whether the user wants the attached photo changed rather than described. */
export function wantsEdit(text: string): boolean {
  return /(?:عدل|عدّل|غير|غيّر|حول|حوّل|خليها|خليه|خلى|edit|change|make it|turn it into|restyle|remix)/i.test(text);
}

/** Edits an image with Workers AI image to image. Returns the new bytes, or null. */
export async function editImage(
  ai: AiBinding,
  model: string,
  prompt: string,
  image: Uint8Array,
): Promise<Uint8Array | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), 45_000);
  });
  try {
    // Base64 keeps the payload small; a byte array of a multi-megabyte photo was timing out.
    const result = (await Promise.race([
      ai.run(model, { prompt: enhancePrompt(prompt), image: toBase64(image), strength: 0.6 }),
      timeout,
    ])) as { image?: string } | null;
    if (!result?.image) {
      console.log(JSON.stringify({ event: "image_edit_empty", model }));
      return null;
    }
    return fromBase64(result.image);
  } catch (error) {
    const kind = error instanceof Error ? error.message.slice(0, 120) : "unknown";
    console.log(JSON.stringify({ event: "image_edit_error", model, kind }));
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Picks the drawing model that fits the request: anime and flat art get their own model. */
export function pickImageModel(request: string, realisticModel: string, animeModel: string): string {
  return /انيمي|أنيمي|anime|cartoon|كاريكاتير|رسم|illustration|manga|مانجا/i.test(request) ? animeModel : realisticModel;
}

/**
 * Renders an image with Workers AI, trying each model in turn,
 * so a model that is unavailable falls back instead of failing.
 */
export async function generateImage(
  ai: AiBinding,
  model: string | string[],
  prompt: string,
): Promise<Uint8Array | null> {
  const models = Array.isArray(model) ? model : [model];
  for (const candidate of models) {
    const image = await runImageModel(ai, candidate, prompt);
    if (image) return image;
  }
  return null;
}

async function runImageModel(ai: AiBinding, model: string, prompt: string): Promise<Uint8Array | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), 25_000);
  });
  try {
    const result = (await Promise.race([
      ai.run(model, { prompt, steps: 4 }),
      timeout,
    ])) as { image?: string } | null;
    const encoded = result?.image;
    if (!encoded) return null;
    return fromBase64(encoded);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
