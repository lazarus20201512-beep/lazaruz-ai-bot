import { detectLang, formatReset, STRINGS, systemPrompt, type Lang } from "./i18n";
import { isAllowed, nextReset, parseIds, readLimits } from "./limits";
import {
  documentKind,
  downloadTelegramFile,
  editImage,
  generateImage,
  imagePrompt,
  pickImageModel,
  MAX_DOCUMENT_BYTES,
  MAX_PHOTO_BYTES,
  MAX_TEXT_CHARS,
  MAX_VOICE_BYTES,
  speak,
  toBase64,
  transcribe,
  wantsEdit,
  wantsVoice,
} from "./media";
import { ChatMemory, Escalations, UserDirectory } from "./memory";
import { PRIVACY_HTML, privacyNotice, privacyReply } from "./privacy";
import { Conversations } from "./conversations";
import type { ChatClient } from "./chat";
import { CaptureClient } from "./api";
import { createGemini } from "./models/gemini";
import { geminiWithTools } from "./models/gemini";
import { createGroq } from "./models/groq";
import { createOpenRouter } from "./models/openrouter";
import type { Attachment, ModelProvider } from "./models/types";
import { findUrls, needsSearch, readPage, webSearch } from "./search";
import { TOOL_DECLARATIONS, runTool } from "./tools";
import { findVideoLink, resolveVideo, speakRemote, wantsDownload } from "./video";
import { expandImagePrompt } from "./imageprompt";
import { pollinationsImage } from "./pollinations";
import { formatDuration, readVideo, videoId } from "./youtube";
import { createWorkersAi, type AiBinding } from "./models/workersai";
import { route } from "./router";
import { TelegramClient } from "./telegram";

export { ChatMemory, Conversations, Escalations, UserDirectory };

const MAX_INPUT_LENGTH = 2000;
const TYPING_INTERVAL_MS = 4000;

/** What to ask about when someone sends a file with no words of their own. */
const DEFAULT_ASK: Record<Lang, { photo: string; pdf: string }> = {
  ar: { photo: "شوف الصورة دي وقولي إيه اللي فيها.", pdf: "اقرا الملف ده وقولي أهم اللي فيه." },
  en: { photo: "Look at this photo and tell me what is in it.", pdf: "Read this file and tell me the key points." },
};

/** Bindings, variables and secrets of the Worker. */
export interface Env {
  CHAT_MEMORY: DurableObjectNamespace<ChatMemory>;
  USER_DIR?: DurableObjectNamespace<UserDirectory>;
  ESCALATIONS?: DurableObjectNamespace<Escalations>;
  CONVERSATIONS?: DurableObjectNamespace<Conversations>;
  AI: AiBinding;
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  GEMINI_API_KEY: string;
  GROQ_API_KEY: string;
  GEMINI_MODEL: string;
  GROQ_MODEL: string;
  WORKERS_AI_MODEL: string;
  WORKERS_AI_REASON_MODEL?: string;
  WORKERS_AI_FAST_MODEL?: string;
  POLLINATIONS_MODEL?: string;
  IMAGE_MODEL: string;
  GEMINI_PRO_MODEL: string;
  TAVILY_API_KEY?: string;
  WHISPER_MODEL: string;
  TTS_MODEL: string;
  IMG2IMG_MODEL: string;
  IMAGE_MODEL_ANIME: string;
  OPENROUTER_MODEL: string;
  OPENROUTER_API_KEY?: string;
  APP_KEY?: string;
  WHATSAPP_TOKEN?: string;
  WHATSAPP_PHONE_ID?: string;
  WHATSAPP_VERIFY_TOKEN?: string;
  VIDEO_SERVICE_URL?: string;
  VIDEO_SERVICE_KEY?: string;
  DAILY_LIMIT?: string;
  MINUTE_LIMIT?: string;
  ARABIC_TIMEZONE?: string;
  ADMIN_IDS?: string;
  ALLOWED_USER_IDS?: string;
}

interface IncomingMessage {
  text: string;
  chatId: number;
  userId: number;
  firstName?: string;
  username?: string;
  languageCode?: string;
  photoFileId?: string;
  documentFileId?: string;
  documentName?: string;
  documentMime?: string;
  documentSize?: number;
  voiceFileId?: string;
  allowMarkdown?: boolean;
  extraContext?: string;
  photoData?: Uint8Array;
  voiceData?: Uint8Array;
  documentData?: Uint8Array;
}

interface Update {
  message?: {
    text?: string;
    caption?: string;
    photo?: { file_id?: string }[];
    document?: { file_id?: string; file_name?: string; mime_type?: string; file_size?: number };
    voice?: { file_id?: string };
    audio?: { file_id?: string };
    chat?: { id?: number; type?: string };
    from?: { id?: number; is_bot?: boolean; first_name?: string; username?: string; language_code?: string };
  };
}

/** Accepts new private messages from people: text, photos, and documents. */
export function readMessage(update: Update | null): IncomingMessage | null {
  const message = update?.message;
  const chatId = message?.chat?.id;
  const userId = message?.from?.id;
  if (!message || message.chat?.type !== "private" || message.from?.is_bot) return null;
  if (typeof chatId !== "number" || typeof userId !== "number") return null;
  const photo = message.photo?.at(-1)?.file_id;
  const document = message.document?.file_id ? message.document : undefined;
  const voice = message.voice?.file_id ?? message.audio?.file_id;
  const text = message.text ?? message.caption ?? "";
  if (!text && !photo && !document && !voice) return null;
  return {
    text,
    chatId,
    userId,
    firstName: message.from?.first_name,
    username: message.from?.username,
    languageCode: message.from?.language_code,
    photoFileId: photo,
    documentFileId: document?.file_id,
    documentName: document?.file_name,
    documentMime: document?.mime_type,
    documentSize: document?.file_size,
    voiceFileId: voice,
  };
}

async function sameSecret(received: string | null, expected: string): Promise<boolean> {
  if (!received || !expected) return false;
  const encoder = new TextEncoder();
  const [a, b] = await Promise.all(
    [received, expected].map((value) => crypto.subtle.digest("SHA-256", encoder.encode(value))),
  );
  const left = new Uint8Array(a!);
  const right = new Uint8Array(b!);
  return left.reduce((difference, byte, index) => difference | (byte ^ right[index]!), 0) === 0;
}

async function hashChatId(chatId: number, key: string): Promise<string> {
  const encoder = new TextEncoder();
  const hmacKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", hmacKey, encoder.encode(String(chatId)));
  return [...new Uint8Array(signature).slice(0, 6)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function buildProviders(env: Env, escalate = false): ModelProvider[] {
  const pro = createGemini(env.GEMINI_API_KEY, env.GEMINI_PRO_MODEL, "gemini-pro");
  const lite = createGemini(env.GEMINI_API_KEY, env.GEMINI_MODEL);
  const openrouter = env.OPENROUTER_API_KEY
    ? [createOpenRouter(env.OPENROUTER_API_KEY, env.OPENROUTER_MODEL)]
    : [];
  // The free Workers AI models cover what the Gemini keys cannot: code, reasoning, and a fast lane.
  const fallbacks = [
    createWorkersAi(env.AI, env.WORKERS_AI_MODEL),
    createWorkersAi(env.AI, env.WORKERS_AI_REASON_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
    createWorkersAi(env.AI, env.WORKERS_AI_FAST_MODEL || "@cf/meta/llama-3.1-8b-instruct"),
  ];
  return [escalate ? pro : lite, lite, createGroq(env.GROQ_API_KEY, env.GROQ_MODEL), ...openrouter, ...fallbacks]
    .filter((provider, index, all) => all.indexOf(provider) === index);
}

/** Lets the model call at most two tools per message. */
function toolRunner(chat: string, limit = 2) {
  let used = 0;
  return async (name: string, args: Record<string, unknown>): Promise<unknown> => {
    if (used >= limit) return { error: "tool budget reached for this message" };
    used += 1;
    const started = Date.now();
    const value = await runTool(name, args);
    console.log(JSON.stringify({ event: "tool", chat, name, ms: Date.now() - started }));
    return value;
  };
}

/** Questions worth the larger, rate limited model: long, explicit, or carrying a PDF. */
const DEEP_HINTS =
  /فكر|فكّر|بالتفصيل|حلل|قارن بين|خطة|مراجعة كود|كود|برمجة|think|step by step|in detail|explain why|compare|code review|debug|architecture/i;

export function shouldEscalate(text: string, attachments: Attachment[]): boolean {
  if (attachments.some((file) => file.mimeType === "application/pdf")) return true;
  if ([...text].length > 400) return true;
  return DEEP_HINTS.test(text);
}

function memoryFor(env: Env, name: string) {
  return env.CHAT_MEMORY.get(env.CHAT_MEMORY.idFromName(name));
}

/** The saved conversations of the web app. */
function conversationsFor(env: Env) {
  if (!env.CONVERSATIONS) return null;
  return env.CONVERSATIONS.get(env.CONVERSATIONS.idFromName("web"));
}

/** The queue of requests the bot could not finish, for the developer to pick up. */
function escalationsFor(env: Env) {
  if (!env.ESCALATIONS) return null;
  return env.ESCALATIONS.get(env.ESCALATIONS.idFromName("queue"));
}

/** The single directory that records who uses the bot and what they last asked. */
function directoryFor(env: Env) {
  // The binding is absent in the unit tests, which do not run Durable Objects.
  if (!env.USER_DIR) return null;
  return env.USER_DIR.get(env.USER_DIR.idFromName("directory"));
}


/** Describes the photo, then draws it again with the requested change (no img2img on this account). */
async function restyleImage(env: Env, bytes: Uint8Array, instruction: string): Promise<Uint8Array | null> {
  let subject = "";
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                { text: "Describe this photo in one English sentence: the subject, the setting, the light and the colours. Answer with the sentence only." },
                { inlineData: { mimeType: "image/jpeg", data: toBase64(bytes) } },
              ],
            },
          ],
          generationConfig: { temperature: 0.4, maxOutputTokens: 120 },
        }),
        signal: AbortSignal.timeout(20_000),
      },
    );
    if (response.ok) {
      const data = (await response.json()) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
      subject = (data.candidates?.[0]?.content?.parts ?? [])
        .filter((part) => !part.thought && part.text)
        .map((part) => part.text ?? "")
        .join(" ")
        .trim();
    }
  } catch {
    subject = "";
  }
  const base = subject || "a photo of the same subject, same framing";
  const prompt = `${base}. Apply this change: ${instruction.slice(0, 300)}. Keep the same subject and scene, photorealistic, high detail, natural light.`;
  console.log(JSON.stringify({ event: "restyle", hasSubject: subject.length > 0 }));
  const drawn = await pollinationsImage(prompt, env.POLLINATIONS_MODEL || "flux");
  if (drawn) return drawn;
  return generateImage(env.AI, [env.IMAGE_MODEL], prompt);
}


/**
 * Hands a failed request to the developer: the user hears one line, the owner gets the
 * request with the photo, and the queue keeps it so nothing is lost.
 */
async function escalateToDeveloper(
  env: Env,
  telegram: ChatClient,
  message: IncomingMessage,
  kind: string,
  image?: Uint8Array,
): Promise<void> {
  const strings = STRINGS[detectLang(message.text, message.languageCode)];
  const queue = escalationsFor(env);
  const id = queue
    ? await queue.add({ userId: message.userId, name: message.firstName, kind, text: message.text, image }).catch(() => 0)
    : 0;
  await telegram.sendMessage(message.chatId, strings.escalated).catch(() => undefined);
  const admin = (env.ADMIN_IDS ?? "").split(",").map((value) => value.trim()).filter(Boolean)[0];
  if (!admin) return;
  const who = message.username ? `@${message.username}` : message.firstName ?? "unknown";
  const line = `طلب محتاج تدخل (#${id})\nالنوع: ${kind}\nالمستخدم: ${who} (${message.userId})\nالطلب: ${message.text.slice(0, 300)}`;
  const client = new TelegramClient(env.TELEGRAM_BOT_TOKEN);
  if (image) await client.sendPhoto(Number(admin), image, line.slice(0, 900)).catch(() => false);
  else await client.sendMessage(Number(admin), line).catch(() => undefined);
  console.log(JSON.stringify({ event: "escalation", id, kind }));
}


/** The Android app's chat endpoint: text in, answer (plus any picture or voice) out. */
async function handleAppChat(env: Env, request: Request): Promise<Response> {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (!env.APP_KEY) return new Response("not configured", { status: 503 });
  const key = request.headers.get("x-app-key");
  if (!key || !(await sameSecret(key, env.APP_KEY))) return new Response("Unauthorized", { status: 401 });
  const body = (await request.json().catch(() => null)) as {
    message?: string;
    sessionId?: string;
    lang?: "ar" | "en";
    imageBase64?: string;
    imageMime?: string;
    voiceBase64?: string;
    documentBase64?: string;
    documentName?: string;
    documentMime?: string;
    conversationId?: string;
    model?: string;
  } | null;
  if (!body) return new Response("Bad request", { status: 400 });
  const text = (body.message ?? "").trim();
  const session = (body.sessionId ?? "app").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || "app";
  const decode = (value?: string): Uint8Array | undefined => {
    if (!value) return undefined;
    try {
      const binary = atob(value);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
      return bytes;
    } catch {
      return undefined;
    }
  };
  const photo = decode(body.imageBase64);
  const voice = decode(body.voiceBase64);
  const document = decode(body.documentBase64);
  if (!text && !photo && !voice && !document) return new Response("Empty", { status: 400 });

  // The app gets its own user id per session, so its memory and limits stay separate from Telegram.
  const userId = 900000000 + (session.split("").reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 90000000, 7));
  const message: IncomingMessage = {
    text,
    chatId: userId,
    userId,
    firstName: "App user",
    languageCode: body.lang,
    allowMarkdown: true,
    photoData: photo,
    voiceData: voice,
    documentData: document,
    documentName: body.documentName,
    documentMime: body.documentMime ?? "application/pdf",
    documentSize: document?.length,
    photoFileId: photo ? "app" : undefined,
    voiceFileId: voice ? "app" : undefined,
    documentFileId: document ? "app" : undefined,
  };
  // Retrieval first: the conversation's documents, then the open web, so the answer carries sources.
  const sources: { title: string; url?: string; from: string }[] = [];
  const answerLang: Lang = body.lang === "en" ? "en" : "ar";
  let context = "";
  const store = body.conversationId ? conversationsFor(env) : null;
  if (store && body.conversationId && text) {
    const hits = await store.retrieve(body.conversationId, text).catch(() => []);
    if (hits.length > 0) {
      context += hits
        .map((hit) => `[من الملف ${hit.doc} — مقطع ${hit.seq + 1}]\n${hit.body}`)
        .join("\n\n");
      sources.push(...hits.map((hit) => ({ title: `${hit.doc} — مقطع ${hit.seq + 1}`, from: "file" })));
    }
  }
  if (text && env.TAVILY_API_KEY && needsSearch(text)) {
    const lookup = await webSearch(text, answerLang, env.TAVILY_API_KEY).catch(() => null);
    if (lookup && lookup.results.length > 0) {
      context += `\n\n[web]\n${lookup.results
        .map((item) => `- ${item.title}${item.url ? ` ${item.url}` : ""}${item.snippet ? `: ${item.snippet}` : ""}`)
        .join("\n")}`;
      sources.push(
        ...lookup.results
          .filter((item) => item.url)
          .map((item) => ({ title: item.title || item.url || "", url: item.url, from: "web" })),
      );
    }
  }
  if (context) message.extraContext = context;

  const client = new CaptureClient();
  try {
    await processMessage(env, message, client, { model: body.model });
  } catch {
    return json({ error: "failed" }, 500);
  }
  const reply = client.toJson();
  // A saved conversation keeps both sides, so the app can list and reopen it.
  if (store && body.conversationId) {
    if (text) await store.append(body.conversationId, "user", text);
    if (reply.text) await store.append(body.conversationId, "assistant", reply.text);
  }
  return json({ ...reply, conversationId: body.conversationId ?? null, sources });
}


/** Every /api route the web app uses. One key check covers them all. */
async function handleAppApi(env: Env, request: Request, url: URL): Promise<Response> {
  if (!env.APP_KEY) return json({ error: "not configured" }, 503);
  const key = request.headers.get("x-app-key");
  if (!key || !(await sameSecret(key, env.APP_KEY))) return json({ error: "unauthorized" }, 401);

  const store = conversationsFor(env);
  if (!store) return json({ error: "conversations unavailable" }, 503);
  const parts = url.pathname.split("/").filter(Boolean); // api, conversations, <id>, <action>

  if (url.pathname === "/api/documents" && request.method === "POST") {
    const body = (await request.json().catch(() => null)) as { conversationId?: string; name?: string; text?: string } | null;
    if (!body?.conversationId || !body.text) return json({ error: "bad request" }, 400);
    const chunks = await store.addDocument(body.conversationId, body.name?.slice(0, 80) ?? "document", body.text);
    return json({ chunks });
  }
  if (url.pathname === "/api/status" && request.method === "GET") {
    return json({
      models: [
        { id: "flash-lite", label: "Gemini Flash-Lite", state: "primary" },
        { id: "flash", label: "Gemini Flash", state: "primary" },
        { id: "workers-ai", label: "Workers AI", state: "fallback" },
      ],
      conversations: await store.count(),
      tools: TOOL_DECLARATIONS.length,
      errors: await (async () => {
        const stats = memoryFor(env, "status");
        return typeof (stats as unknown as { recentErrors?: () => Promise<string[]> }).recentErrors === "function"
          ? await (stats as unknown as { recentErrors: () => Promise<string[]> }).recentErrors()
          : [];
      })(),
      video: Boolean(env.VIDEO_SERVICE_URL),
    });
  }
  if (url.pathname === "/api/chat" && request.method === "POST") return handleAppChat(env, request);
  if (url.pathname === "/api/stream" && request.method === "POST") return handleStream(env, request);
  if (url.pathname === "/api/regenerate" && request.method === "POST") return handleRegenerate(env, request);
  if (url.pathname === "/api/models" && request.method === "GET") {
    return json({
      models: [
        { id: "flash-lite", label: "Gemini Flash-Lite", detail: "fast, free tier" },
        { id: "flash", label: "Gemini Flash", detail: "stronger, rate limited" },
        { id: "workers-ai", label: "Workers AI", detail: "free fallback models" },
      ],
    });
  }
  if (parts[1] === "conversations") {
    if (parts.length === 2 && request.method === "GET") return json({ conversations: await store.list() });
    if (parts.length === 2 && request.method === "POST") {
      const body = (await request.json().catch(() => ({}))) as { title?: string; model?: string };
      const id = crypto.randomUUID();
      const chat = await store.create(id, body.title?.slice(0, 80) ?? "", body.model ?? "flash-lite");
      return json({ conversation: chat });
    }
    const id = parts[2];
    if (!id) return json({ error: "bad request" }, 400);
    if (parts.length === 3 && request.method === "GET") return json({ messages: await store.messages(id) });
    if (parts.length === 3 && request.method === "DELETE") {
      await store.remove(id);
      return json({ ok: true });
    }
    if (parts[3] === "model" && request.method === "POST") {
      const body = (await request.json().catch(() => ({}))) as { model?: string };
      if (body.model) await store.setModel(id, body.model);
      return json({ ok: true });
    }
  }
  return json({ error: "not found" }, 404);
}

function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
}

/** Regenerates the last answer of a saved conversation. */
async function handleRegenerate(env: Env, request: Request): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { conversationId?: string; model?: string; lang?: "ar" | "en" } | null;
  const store = conversationsFor(env);
  if (!body?.conversationId || !store) return json({ error: "bad request" }, 400);
  const history = await store.messages(body.conversationId);
  const lastUser = [...history].reverse().find((entry) => entry.role === "user");
  if (!lastUser) return json({ error: "nothing to regenerate" }, 400);
  await store.dropLastAnswer(body.conversationId);
  const client = new CaptureClient();
  const message: IncomingMessage = {
    text: lastUser.content,
    chatId: appUserId(body.conversationId),
    userId: appUserId(body.conversationId),
    firstName: "App user",
    languageCode: body.lang,
  };
  await processMessage(env, message, client);
  const reply = client.toJson();
  await store.append(body.conversationId, "assistant", reply.text);
  return json({ ...reply, conversationId: body.conversationId });
}

/** A stable id per web session, kept apart from Telegram users. */
function appUserId(session: string): number {
  return 900000000 + (session.split("").reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 90000000, 7));
}


/** Streams one answer token by token as server-sent events. */
async function handleStream(env: Env, request: Request): Promise<Response> {
  const body = (await request.json().catch(() => null)) as {
    message?: string;
    conversationId?: string;
    lang?: "ar" | "en";
    model?: string;
  } | null;
  const text = (body?.message ?? "").trim();
  if (!text) return json({ error: "empty" }, 400);
  const lang: Lang = body?.lang === "en" ? "en" : "ar";
  const store = body?.conversationId ? conversationsFor(env) : null;
  const history = store && body?.conversationId ? await store.messages(body.conversationId) : [];
  // The streamed answer gets the same retrieval as the plain one, so files and web sources reach it too.
  const sources: { title: string; url?: string; from: string }[] = [];
  let context = "";
  if (store && body?.conversationId) {
    const hits = await store.retrieve(body.conversationId, text).catch(() => []);
    if (hits.length > 0) {
      context += hits.map((hit) => `[من الملف ${hit.doc} — مقطع ${hit.seq + 1}]\n${hit.body}`).join("\n\n");
      sources.push(...hits.map((hit) => ({ title: `${hit.doc} — مقطع ${hit.seq + 1}`, from: "file" })));
    }
  }
  if (env.TAVILY_API_KEY && needsSearch(text)) {
    const lookup = await webSearch(text, lang, env.TAVILY_API_KEY).catch(() => null);
    if (lookup && lookup.results.length > 0) {
      context += `\n\n[web]\n${lookup.results
        .map((item) => `- ${item.title}${item.url ? ` ${item.url}` : ""}${item.snippet ? `: ${item.snippet}` : ""}`)
        .join("\n")}`;
      sources.push(
        ...lookup.results.filter((item) => item.url).map((item) => ({ title: item.title || item.url || "", url: item.url, from: "web" })),
      );
    }
  }
  const prompt = context ? `${text}\n\n[context]\n${context}` : text;
  const contents = [
    ...history.slice(-10).map((entry) => ({ role: entry.role === "assistant" ? "model" : "user", parts: [{ text: entry.content }] })),
    { role: "user", parts: [{ text: prompt }] },
  ];
  const model = body?.model === "flash" ? env.GEMINI_PRO_MODEL : env.GEMINI_MODEL;
  const upstream = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt(lang, { markdown: true }) }] },
        contents,
        generationConfig: { temperature: 0.7, maxOutputTokens: 1500 },
      }),
    },
  );
  if (!upstream.ok || !upstream.body) return json({ error: "upstream" }, 502);
  if (store && body?.conversationId) await store.append(body.conversationId, "user", text);

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let full = "";
  let carry = "";
  const reader = upstream.body.getReader();
  let first = true;
  const stream = new ReadableStream({
    async pull(controller) {
      // Sources go out first: a stream can end without a final event.
      if (first) {
        first = false;
        if (sources.length > 0) controller.enqueue(encoder.encode(`data: ${JSON.stringify({ sources })}\n\n`));
      }
      const { done, value } = await reader.read();
      if (done) {
        if (store && body?.conversationId && full) await store.append(body.conversationId, "assistant", full);
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ done: true, sources })}\n\n`));
        controller.close();
        return;
      }
      // A network chunk can cut an event in half, so only complete lines are parsed
      // and the remainder waits for the next chunk.
      carry += decoder.decode(value, { stream: true });
      const lines = carry.split("\n");
      carry = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        try {
          const parsed = JSON.parse(line.slice(6)) as {
            candidates?: { content?: { parts?: { text?: string }[] } }[];
          };
          const delta = (parsed.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? "").join("");
          if (delta) {
            full += delta;
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ delta })}\n\n`));
          }
        } catch {
          /* malformed event: skip it rather than the whole answer */
        }
      }
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache" },
  });
}


/**
 * Compatibility route for the OPEN MIND AI (Claude) Android app, which speaks a different shape:
 * {conversation_id, messages:[{role,content}], model} in, {reply, model} out.
 */
async function handleCompatChat(env: Env, request: Request): Promise<Response> {
  const body = (await request.json().catch(() => null)) as {
    conversation_id?: string;
    conversationId?: string;
    messages?: { role?: string; content?: string }[];
    model?: string;
  } | null;
  if (!body) return json({ detail: "bad request" }, 400);
  const messages = body.messages ?? [];
  const lastUser = [...messages].reverse().find((entry) => entry.role === "user");
  if (!lastUser?.content) return json({ detail: "messages with a user turn are required" }, 422);
  const conversationId = body.conversation_id ?? body.conversationId;
  const model = body.model === "flash" ? "flash" : body.model === "workers-ai" ? "workers-ai" : "flash-lite";
  const session = conversationId ?? "compat";
  const client = new CaptureClient();
  const message: IncomingMessage = {
    text: lastUser.content,
    chatId: appUserId(session),
    userId: appUserId(session),
    firstName: "App user",
    languageCode: /[\u0600-\u06FF]/.test(lastUser.content) ? "ar" : undefined,
    allowMarkdown: true,
  };
  try {
    await processMessage(env, message, client, { model });
  } catch {
    return json({ detail: "failed" }, 500);
  }
  const reply = client.toJson();
  const store = conversationId ? conversationsFor(env) : null;
  if (store && conversationId) {
    await store.append(conversationId, "user", lastUser.content).catch(() => undefined);
    if (reply.text) await store.append(conversationId, "assistant", reply.text).catch(() => undefined);
  }
  return json({
    reply: reply.text,
    model,
    conversation_id: conversationId ?? null,
    images: reply.images,
    audio: reply.audio,
    sources: [],
  });
}

/** The app's own conversation routes, in the shape it expects. */
async function handleCompatApi(env: Env, request: Request, url: URL): Promise<Response> {
  const store = conversationsFor(env);
  if (!store) return json({ detail: "unavailable" }, 503);
  const parts = url.pathname.split("/").filter(Boolean); // api, v1, conversations, <id>, messages
  if (parts[2] === "conversations") {
    if (parts.length === 3 && request.method === "GET") {
      return json(await store.list());
    }
    if (parts.length === 3 && request.method === "POST") {
      const id = crypto.randomUUID();
      const chat = await store.create(id, "New conversation", "flash-lite");
      return json({ id: chat.id, title: chat.title, created_at: chat.updated, updated_at: chat.updated });
    }
    const id = parts[3] ?? "";
    if (!id) return json({ detail: "not found" }, 404);
    if (parts.length === 4 && request.method === "DELETE") {
      await store.remove(id);
      return json({ deleted: true });
    }
    if (parts[4] === "messages" && request.method === "GET") {
      const stored = await store.messages(id);
      return json(stored.map((entry) => ({ role: entry.role, content: entry.content, created_at: entry.at })));
    }
  }
  if (parts[2] === "providers" && request.method === "GET") {
    return json({ configured: true, provider: "MO.AI Worker", model: "gemini-3.5-flash-lite", models: ["flash-lite", "flash", "workers-ai"] });
  }
  if (parts[2] === "health") return json({ status: "ok", time: Date.now() });
  return json({ detail: "not found" }, 404);
}

async function handleCommand(
  env: Env,
  telegram: ChatClient,
  message: IncomingMessage,
  lang: Lang,
): Promise<void> {
  const strings = STRINGS[lang];
  const command = message.text.split(/[\s@]/)[0]!.toLowerCase();
  const { chatId, userId } = message;
  let reply: string;
  if (command === "/start") reply = strings.start;
  else if (command === "/about") {
    reply = strings.about(readLimits(env.DAILY_LIMIT, env.MINUTE_LIMIT).daily);
  } else if (command === "/reset") {
    await memoryFor(env, `chat:${chatId}`).reset();
    reply = strings.reset;
  } else if (command === "/queue") {
    const admin = (env.ADMIN_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean);
    if (!admin.includes(String(userId))) {
      await telegram.sendMessage(chatId, strings.adminOnly).catch(() => undefined);
      return;
    }
    const queue = escalationsFor(env);
    const open = queue ? await queue.list() : [];
    const zone = env.ARABIC_TIMEZONE ?? "Africa/Cairo";
    const lines = open.map((entry) => {
      const when = new Intl.DateTimeFormat("en-GB", { timeZone: zone, dateStyle: "short", timeStyle: "short" }).format(entry.at);
      return `#${entry.id} · ${entry.kind} · ${entry.name || entry.userId} (${entry.userId}) · ${when}\n   ${entry.text}`;
    });
    await telegram.sendMessage(chatId, `Escalations: ${open.length}\n${lines.join("\n")}`.slice(0, 3800)).catch(() => undefined);
    return;
  } else if (command === "/users") {
    const admin = (env.ADMIN_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean);
    if (!admin.includes(String(userId))) {
      await telegram.sendMessage(chatId, strings.adminOnly).catch(() => undefined);
      return;
    }
    const directory = directoryFor(env);
    const people = directory ? await directory.list() : [];
    const total = directory ? await directory.count() : 0;
    const zone = env.ARABIC_TIMEZONE ?? "Africa/Cairo";
    const lines = people.map((person, index) => {
      const when = new Intl.DateTimeFormat("en-GB", { timeZone: zone, dateStyle: "short", timeStyle: "short" }).format(person.lastSeen);
      const who = person.username ? `@${person.username}` : person.name || String(person.id);
      return `${index + 1}. ${person.name || "-"} (${who}) · ${person.lang || "?"} · ${person.messages} msg · ${when}\n   ${person.lastQuestion || "-"}`;
    });
    const sent = await telegram.sendMessage(chatId, `Users: ${total}\n${lines.join("\n")}`.slice(0, 3800)).catch(() => false);
    console.log(JSON.stringify({ event: "users_list", total, sent }));
    return;
  } else if (command === "/privacy") {
    reply = privacyReply(lang);
  } else if (command === "/stats") {
    if (!parseIds(env.ADMIN_IDS).has(userId)) reply = strings.adminOnly;
    else {
      const stats = await memoryFor(env, "stats").stats(Date.now());
      const lines = Object.entries(stats).map(([name, value]) => `${name}: ${value}`);
      reply = ["Today (UTC)", ...(lines.length ? lines : ["no activity"])].join("\n");
    }
  } else reply = strings.help;
  await telegram.sendMessage(chatId, reply);
}

/** Keeps the typing indicator alive and posts a placeholder when the answer is slow. */
function showProgress(telegram: ChatClient, chatId: number, placeholder: string) {
  const typing = () => telegram.sendChatAction(chatId).catch(() => undefined);
  let pending: Promise<number | undefined> | undefined;
  void typing();
  const timer = setInterval(() => {
    pending ??= telegram.sendMessage(chatId, placeholder).catch(() => undefined);
    void typing();
  }, TYPING_INTERVAL_MS);
  return async (text: string): Promise<void> => {
    clearInterval(timer);
    const placeholderId = await pending;
    if (placeholderId === undefined) await telegram.sendMessage(chatId, text);
    else await telegram.editMessageText(chatId, placeholderId, text);
  };
}

async function answer(
  env: Env,
  telegram: ChatClient,
  message: IncomingMessage,
  lang: Lang,
  options: { model?: string } = {},
): Promise<void> {
  const strings = STRINGS[lang];
  const { chatId, userId, text } = message;
  if ([...text].length > MAX_INPUT_LENGTH) {
    await telegram.sendMessage(chatId, strings.tooLong(MAX_INPUT_LENGTH));
    return;
  }

  const memory = memoryFor(env, `chat:${chatId}`);
  const stats = memoryFor(env, "stats");
  const now = Date.now();
  const reset = () => formatReset(lang, nextReset(now), now, env.ARABIC_TIMEZONE || "Africa/Cairo");
  const isAdmin = parseIds(env.ADMIN_IDS).has(userId);

  if (!isAdmin) {
    const admission = await memory.admit(readLimits(env.DAILY_LIMIT, env.MINUTE_LIMIT), now);
    if (admission !== "ok") {
      const reply = admission === "daily" ? strings.dailyLimit(reset()) : strings.minuteLimit;
      await telegram.sendMessage(chatId, reply);
      return;
    }
  }

  // Everything that can throw runs before the typing timer starts.
  const chat = await hashChatId(chatId, env.TELEGRAM_WEBHOOK_SECRET);

  const fail = async (reply: string): Promise<void> => {
    if (!isAdmin) await memory.refund(now);
    await telegram.sendMessage(chatId, reply);
  };

  const drawing = message.photoFileId || message.documentFileId ? null : imagePrompt(text);
  if (drawing) {
    await telegram.sendChatAction(chatId).catch(() => undefined);
    const model = pickImageModel(drawing, env.IMAGE_MODEL, env.IMAGE_MODEL_ANIME);
    console.log(JSON.stringify({ event: "image_model", chat, model }));
    // The request is widened into one detailed English prompt first, so the picture matches it.
    const expanded = await expandImagePrompt(env.GEMINI_API_KEY, env.GEMINI_MODEL, drawing, lang);
    let image = await pollinationsImage(expanded, env.POLLINATIONS_MODEL || "flux");
    let provider = "pollinations";
    if (!image) {
      image = await generateImage(env.AI, [model, env.IMAGE_MODEL], expanded);
      provider = "workersai";
    }
    console.log(JSON.stringify({ event: "image_provider", chat, provider, bytes: image?.length ?? 0 }));
    if (!image) {
      await stats.increment("failed_image", now);
      await escalateToDeveloper(env, telegram, message, "image-generate");
      return;
    }
    console.log(JSON.stringify({ event: "image", chat, bytes: image.length }));
    const sent = await telegram.sendPhoto(chatId, image, drawing.slice(0, 200));
    if (!sent) await telegram.sendMessage(chatId, strings.imageFailed);
    await memory.append({ role: "user", content: text });
    await memory.append({ role: "assistant", content: "I sent the picture." });
    await stats.increment("answered_image", now);
    return;
  }

  const videoLink = findVideoLink(text);
  // A message that is only a video link is a download request too.
  const onlyLink = videoLink !== null && text.replace(videoLink ?? "", "").trim().length === 0;
  if (videoLink && (wantsDownload(text) || onlyLink) && env.VIDEO_SERVICE_URL && env.VIDEO_SERVICE_KEY) {
    await telegram.sendChatAction(chatId).catch(() => undefined);
    const clip = await resolveVideo(env.VIDEO_SERVICE_URL, env.VIDEO_SERVICE_KEY, videoLink);
    if (clip === "too_big" || clip === "unsupported" || clip === "login" || clip === null) {
      const failure = clip ?? "failed";
      console.log(JSON.stringify({ event: "video", chat, ok: false, failure }));
      if (failure === "unsupported" || failure === "login" || failure === "too_big") {
        await fail(
          failure === "too_big" ? strings.videoTooBig : failure === "login" ? strings.videoLogin : strings.videoUnsupported,
        );
      } else {
        await escalateToDeveloper(env, telegram, message, "video-download");
      }
      return;
    }
    console.log(JSON.stringify({ event: "video", chat, ok: true, sizeMb: clip.sizeMb }));
    const caption = `${clip.title} (${clip.sizeMb} MB)`;
    let sent = clip.sizeMb <= 19 ? await telegram.sendVideoByUrl(chatId, clip.directUrl, caption) : false;
    if (!sent && clip.sizeMb <= 45) {
      const file = await fetch(clip.directUrl, { signal: AbortSignal.timeout(120_000) })
        .then((response) => (response.ok ? response.arrayBuffer() : null))
        .catch(() => null);
      if (file) sent = await telegram.sendVideoFile(chatId, new Uint8Array(file), caption);
    }
    if (!sent) {
      await fail(strings.videoFailed);
      return;
    }
    await memory.append({ role: "user", content: text });
    await memory.append({ role: "assistant", content: `[video sent] ${clip.title}` });
    await stats.increment("answered_video", now);
    return;
  }

  const attachments: Attachment[] = [];
  let enriched = text;
  if (message.voiceFileId) {
    const bytes = message.voiceData ?? (await downloadTelegramFile(env.TELEGRAM_BOT_TOKEN, message.voiceFileId));
    if (!bytes) {
      await fail(strings.unavailable);
      return;
    }
    if (bytes.length > MAX_VOICE_BYTES) {
      await fail(strings.fileTooLarge(MAX_VOICE_BYTES / 1024 / 1024));
      return;
    }
    const said = await transcribe(env.AI, env.WHISPER_MODEL, bytes);
    console.log(JSON.stringify({ event: "transcribe", chat, ok: said !== null, chars: said?.length ?? 0 }));
    if (!said) {
      await fail(strings.voiceFailed);
      return;
    }
    enriched = said;
  }
  if (message.photoFileId) {
    const bytes = message.photoData ?? (await downloadTelegramFile(env.TELEGRAM_BOT_TOKEN, message.photoFileId));
    if (!bytes) {
      await fail(strings.unavailable);
      return;
    }
    if (bytes.length > MAX_PHOTO_BYTES) {
      await fail(strings.fileTooLarge(MAX_PHOTO_BYTES / 1024 / 1024));
      return;
    }
    if (wantsEdit(text)) {
      await telegram.sendChatAction(chatId).catch(() => undefined);
      let edited = await editImage(env.AI, env.IMG2IMG_MODEL, text, bytes);
      const trueEdit = edited !== null;
      console.log(JSON.stringify({ event: "image_edit", chat, ok: trueEdit, bytes: edited?.length ?? 0 }));
      if (!edited) edited = await restyleImage(env, bytes, text);
      if (edited) {
        const sent = await telegram.sendPhoto(chatId, edited, text.slice(0, 200));
        if (!sent) await fail(strings.imageFailed);
        // Honest note: without img2img on this account the picture is a re-drawing, not a retouch.
        else if (!trueEdit) await telegram.sendMessage(chatId, strings.restyled).catch(() => undefined);
        await memory.append({ role: "user", content: `Please change this photo: ${text}` });
        await memory.append({ role: "assistant", content: "I sent the edited picture." });
        await stats.increment("answered_edit", now);
        return;
      }
      // Nothing could edit it: hand the request, and the photo, to the developer.
      await escalateToDeveloper(env, telegram, message, "image-edit", bytes);
      return;
    }
    attachments.push({ mimeType: "image/jpeg", data: toBase64(bytes) });
    if (!enriched.trim()) enriched = DEFAULT_ASK[lang].photo;
  }
  if (message.documentFileId) {
    const kind = documentKind(message.documentMime, message.documentName);
    if (kind === "none") {
      await fail(strings.fileUnsupported);
      return;
    }
    const limit = MAX_DOCUMENT_BYTES;
    if ((message.documentSize ?? 0) > limit) {
      await fail(strings.fileTooLarge(limit / 1024 / 1024));
      return;
    }
    const bytes = message.documentData ?? (await downloadTelegramFile(env.TELEGRAM_BOT_TOKEN, message.documentFileId));
    if (!bytes) {
      await fail(strings.unavailable);
      return;
    }
    if (bytes.length > limit) {
      await fail(strings.fileTooLarge(limit / 1024 / 1024));
      return;
    }
    if (kind === "pdf") {
      attachments.push({ mimeType: "application/pdf", data: toBase64(bytes) });
      if (!enriched.trim()) enriched = DEFAULT_ASK[lang].pdf;
    } else {
      const body = new TextDecoder().decode(bytes).slice(0, MAX_TEXT_CHARS);
      enriched = `${enriched}\n\n[${message.documentName ?? "file"}]\n${body}`.trim();
    }
  }

  let looked = "";
  if (attachments.length === 0) {
    const urls = findUrls(text);
    const videoIds = urls.map((url) => videoId(url)).filter((id): id is string => id !== null);
    const first = videoIds[0];
    if (first) {
      const video = await readVideo(first).catch(() => null);
      console.log(
        JSON.stringify({ event: "youtube", chat, ok: video !== null, transcript: video?.transcript.length ?? 0 }),
      );
      if (video) {
        const header = `[youtube: ${video.title} — ${video.author} — ${formatDuration(video.seconds)}]`;
        looked = video.transcript ? `${header}\n${video.transcript}` : header;
      }
    }
    if (!looked && urls.length > 0) {
      const pages = await Promise.all(urls.map((url) => readPage(url).catch(() => null)));
      looked = pages
        .filter((page): page is { title: string; text: string } => page !== null)
        .map((page) => `[page: ${page.title}] ${page.text}`)
        .join("\n\n");
      console.log(JSON.stringify({ event: "page", chat, found: pages.filter(Boolean).length }));
    }
    if (!looked && urls.length === 0 && needsSearch(text)) {
      const lookup = await webSearch(text, lang, env.TAVILY_API_KEY).catch(() => ({
        results: [],
        notes: [] as string[],
      }));
      console.log(JSON.stringify({ event: "search", chat, sources: lookup.notes.join(",") }));
      looked = lookup.results
        .map((item) => `- ${item.title}${item.url ? ` ${item.url}` : ""}${item.snippet ? `: ${item.snippet}` : ""}`)
        .join("\n");
    }
  }
  if (looked) enriched = `${enriched}\n\n[web]\n${looked}`;
  if (message.extraContext) enriched = `${enriched}\n\n[context]\n${message.extraContext}`;

  const history = await memory.history();
  const finish = showProgress(telegram, chatId, strings.thinking);
  const escalate = shouldEscalate(text, attachments) || options.model === "flash";
  const skipGemini = options.model === "workers-ai";
  const chain = buildProviders(env, escalate);
  const providers = attachments.length > 0 ? chain.slice(0, escalate ? 2 : 1) : chain;
  if (escalate) console.log(JSON.stringify({ event: "escalate", chat }));
  const request = {
    system: systemPrompt(lang, { markdown: message.allowMarkdown }),
    messages: [...history, { role: "user" as const, content: enriched }],
  };
  let result: { ok: true; text: string; provider: string } | { ok: false; reason: "quota" | "unavailable" };
  if (attachments.length === 0 && !skipGemini) {
    const started = Date.now();
    try {
      const answer = await geminiWithTools(
        env.GEMINI_API_KEY,
        escalate ? env.GEMINI_PRO_MODEL : env.GEMINI_MODEL,
        request,
        TOOL_DECLARATIONS,
        toolRunner(chat),
        3,
      );
      console.log(
        JSON.stringify({ event: "model", chat, provider: "gemini-tools", status: 200, latencyMs: Date.now() - started }),
      );
      result = { ok: true, text: answer, provider: "gemini-tools" };
    } catch {
      result = await route(providers, { ...request, attachments }, (attempt) =>
        console.log(JSON.stringify({ event: "model", chat, ...attempt })),
      );
    }
  } else {
    result = await route(providers, { ...request, attachments }, (attempt) =>
      console.log(JSON.stringify({ event: "model", chat, ...attempt })),
    );
  }

  if (!result.ok) {
    if (!isAdmin) await memory.refund(now);
    await finish(result.reason === "quota" ? strings.quota(reset()) : strings.unavailable);
    await stats.increment(`failed_${result.reason}`, now);
    return;
  }

  await finish(result.text);
  if (wantsVoice(text)) {
    // Arabic speech comes from edge-tts on the helper service; Deepgram Aura covers English.
    let audio =
      lang === "ar" && env.VIDEO_SERVICE_URL && env.VIDEO_SERVICE_KEY
        ? await speakRemote(env.VIDEO_SERVICE_URL, env.VIDEO_SERVICE_KEY, result.text, "ar")
        : null;
    if (!audio) audio = await speak(env.AI, env.TTS_MODEL, result.text, lang);
    console.log(JSON.stringify({ event: "tts", chat, ok: audio !== null, bytes: audio?.length ?? 0 }));
    if (audio) await telegram.sendVoice(chatId, audio);
  }
  await memory.append({ role: "user", content: enriched });
  await memory.append({ role: "assistant", content: result.text });
  await stats.increment(`answered_${result.provider}`, now);
}

async function processMessage(
  env: Env,
  message: IncomingMessage,
  client?: ChatClient,
  options: { model?: string } = {},
): Promise<void> {
  const telegram = client ?? new TelegramClient(env.TELEGRAM_BOT_TOKEN);
  // While no admin is configured, one short line records the sender's numeric id so it can be added.
  if (!env.ADMIN_IDS) console.log(JSON.stringify({ event: "setup", user: message.userId }));
  // The owner's directory learns who is here and what they last asked.
  const adminIds = (env.ADMIN_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean);
  if (!adminIds.includes(String(message.userId))) {
    const question = message.text && !message.text.startsWith("/") ? message.text.slice(0, 120) : undefined;
    const directory = directoryFor(env);
    const first = await directory
      ?.touch({
        id: message.userId,
        name: message.firstName,
        username: message.username,
        lang: message.languageCode,
        question,
      })
      .catch(() => false);
    if (first) {
      // Say it once, up front: conversations are kept and the developer can read them.
      const noticeLang = detectLang(message.text ?? "", message.languageCode);
      await telegram.sendMessage(message.chatId, privacyNotice(noticeLang)).catch(() => undefined);
      const when = new Intl.DateTimeFormat("en-GB", {
        timeZone: env.ARABIC_TIMEZONE ?? "Africa/Cairo",
        dateStyle: "short",
        timeStyle: "short",
      }).format(new Date());
      const admin = adminIds[0];
      if (admin) {
        const who = message.username ? `@${message.username}` : "no username";
        const line = `New user on MO. AI\nName: ${message.firstName ?? "unknown"}\n${who}\nLanguage: ${message.languageCode ?? "unknown"}\nTime: ${when} (${env.ARABIC_TIMEZONE ?? "Africa/Cairo"})`;
        // Owner notices always go through Telegram, even when the reply itself goes to the app.
        const ownerChat = client ? new TelegramClient(env.TELEGRAM_BOT_TOKEN) : telegram;
        const sent = await ownerChat.sendMessage(Number(admin), line).catch(() => false);
        console.log(JSON.stringify({ event: "admin_notice", user: message.userId, sent }));
      }
    }
  }
  const isCommand =
    message.text.startsWith("/") && !/^\/image(?:@\w+)?\s+\S/i.test(message.text);
  const lang = detectLang(isCommand ? "" : message.text, message.languageCode);
  try {
    if (isCommand) await handleCommand(env, telegram, message, lang);
    else await answer(env, telegram, message, lang, options);
  } catch (error) {
    const kind = error instanceof Error ? error.message.slice(0, 120) : "unknown";
    console.log(JSON.stringify({ event: "handler_error", kind }));
    await memoryFor(env, "status").recordError(kind).catch(() => undefined);
    await telegram.sendMessage(message.chatId, STRINGS[lang].failure).catch(() => undefined);
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    // Telegram requires every bot to publish a reachable privacy policy.
    if (url.pathname === "/privacy" && request.method === "GET") {
      return new Response(PRIVACY_HTML, {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "public, max-age=3600",
          "x-content-type-options": "nosniff",
        },
      });
    }
    if (url.pathname.startsWith("/api/v1/")) {
      const key = request.headers.get("x-app-key");
      if (!env.APP_KEY || !key || !(await sameSecret(key, env.APP_KEY))) return json({ detail: "unauthorized" }, 401);
      if (url.pathname === "/api/v1/chat" && request.method === "POST") return handleCompatChat(env, request);
      return handleCompatApi(env, request, url);
    }
    if (url.pathname.startsWith("/api/")) return handleAppApi(env, request, url);
    const isWebhook = url.pathname === "/webhook";
    const isSetup = url.pathname === "/setup";
    if (request.method !== "POST" || (!isWebhook && !isSetup)) {
      return new Response("Not found", { status: 404 });
    }
    const secret = request.headers.get("x-telegram-bot-api-secret-token");
    if (!(await sameSecret(secret, env.TELEGRAM_WEBHOOK_SECRET))) {
      return new Response("Unauthorized", { status: 401 });
    }

    if (isSetup) {
      const telegram = new TelegramClient(env.TELEGRAM_BOT_TOKEN);
      try {
        await telegram.setWebhook(`${url.origin}/webhook`, env.TELEGRAM_WEBHOOK_SECRET);
      } catch {
        return new Response("Webhook registration failed", { status: 502 });
      }
      return new Response("Webhook registered");
    }

    const update = (await request.json().catch(() => null)) as Update | null;
    const message = readMessage(update);
    if (
      message &&
      isAllowed(message.userId, parseIds(env.ALLOWED_USER_IDS), parseIds(env.ADMIN_IDS))
    ) {
      ctx.waitUntil(processMessage(env, message));
    }
    return new Response("OK");
  },
};
