/** One message of a conversation. */
export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/** A file sent with the question: an image or a PDF, already base64 encoded. */
export interface Attachment {
  mimeType: string;
  data: string;
}

/** Input accepted by every provider. */
export interface ModelRequest {
  system: string;
  messages: ChatMessage[];
  attachments?: Attachment[];
}

/** Output returned by every provider. */
export interface ModelResponse {
  text: string;
}

/** A language model backend. */
export interface ModelProvider {
  readonly name: string;
  generate(request: ModelRequest): Promise<ModelResponse>;
}

/** Why a provider could not answer. */
export type FailureKind = "quota" | "unavailable";

/** Error raised by providers, carrying no message content or keys. */
export class ProviderError extends Error {
  constructor(
    readonly kind: FailureKind,
    readonly status: number,
  ) {
    super(`provider ${kind} (${status})`);
    this.name = "ProviderError";
  }
}

/** Time allowed per provider, so that three attempts fit in the Worker's 30 second window. */
export const PROVIDER_TIMEOUT_MS = 8000;

/** Keeps the newest messages that fit a character budget, starting with a user message. */
export function fitHistory(messages: ChatMessage[], maxChars: number): ChatMessage[] {
  let used = 0;
  let start = messages.length;
  while (start > 0) {
    const next = used + messages[start - 1]!.content.length;
    if (next > maxChars && start < messages.length) break;
    used = next;
    start -= 1;
  }
  const kept = messages.slice(start);
  while (kept.length > 1 && kept[0]!.role === "assistant") kept.shift();
  return kept;
}

/** Sends a JSON POST and turns every failure into a ProviderError. */
export async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
  } catch {
    throw new ProviderError("unavailable", 0);
  }
  if (!response.ok) {
    throw new ProviderError(response.status === 429 ? "quota" : "unavailable", response.status);
  }
  try {
    return await response.json();
  } catch {
    throw new ProviderError("unavailable", response.status);
  }
}

/** Trims model output and rejects empty answers. */
export function toResponse(text: string | null | undefined): ModelResponse {
  const trimmed = text?.trim();
  if (!trimmed) throw new ProviderError("unavailable", 200);
  return { text: trimmed };
}
