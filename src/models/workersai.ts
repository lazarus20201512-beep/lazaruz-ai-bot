import {
  fitHistory,
  PROVIDER_TIMEOUT_MS,
  ProviderError,
  toResponse,
  type ModelProvider,
} from "./types";

/** The part of the AI binding used by this project. */
export interface AiBinding {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

interface RunResult {
  response?: string;
  choices?: { message?: { content?: string | null } }[];
}

function classify(error: unknown): ProviderError {
  const message = error instanceof Error ? error.message : "";
  const exhausted = /\b(429|3036|4006)\b|daily free allocation|neurons|rate limit/i.test(message);
  return new ProviderError(exhausted ? "quota" : "unavailable", exhausted ? 429 : 0);
}

/** Creates the last fallback provider. */
export function createWorkersAi(ai: AiBinding, model: string): ModelProvider {
  return {
    name: "workersai",
    async generate({ system, messages }) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), PROVIDER_TIMEOUT_MS);
      });
      let result: RunResult;
      try {
        result = (await Promise.race([
          ai.run(model, {
            messages: [{ role: "system", content: system }, ...fitHistory(messages, 12_000)],
            max_completion_tokens: 1024,
            chat_template_kwargs: { enable_thinking: false },
          }),
          timeout,
        ])) as RunResult;
      } catch (error) {
        throw classify(error);
      } finally {
        clearTimeout(timer);
      }
      return toResponse(result.choices?.[0]?.message?.content ?? result.response);
    },
  };
}
