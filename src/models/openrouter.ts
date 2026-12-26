import { fitHistory, postJson, toResponse, type ModelProvider } from "./types";

interface ChatCompletionResult {
  choices?: { message?: { content?: string | null } }[];
}

/**
 * Creates a provider for OpenRouter's free models. It is only added when a key exists,
 * so the bot keeps working without one.
 */
export function createOpenRouter(apiKey: string, model: string): ModelProvider {
  return {
    name: "openrouter",
    async generate({ system, messages }) {
      const result = (await postJson(
        "https://openrouter.ai/api/v1/chat/completions",
        { authorization: `Bearer ${apiKey}`, "http-referer": "https://github.com/lazaruz/lazaruz-ai-bot", "x-title": "MO. AI" },
        {
          model,
          messages: [{ role: "system", content: system }, ...fitHistory(messages, 12_000)],
          max_tokens: 1500,
        },
      )) as ChatCompletionResult;
      return toResponse(result.choices?.[0]?.message?.content);
    },
  };
}
