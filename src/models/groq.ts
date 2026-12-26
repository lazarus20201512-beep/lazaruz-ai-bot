import { fitHistory, postJson, toResponse, type ModelProvider } from "./types";

interface ChatCompletionResult {
  choices?: { message?: { content?: string | null } }[];
}

/** Creates the first fallback provider. */
export function createGroq(apiKey: string, model: string): ModelProvider {
  return {
    name: "groq",
    async generate({ system, messages }) {
      const result = (await postJson(
        "https://api.groq.com/openai/v1/chat/completions",
        { authorization: `Bearer ${apiKey}` },
        {
          model,
          // The free tier allows few tokens per minute, so the history budget is small.
          messages: [{ role: "system", content: system }, ...fitHistory(messages, 8_000)],
          max_completion_tokens: 1500,
          reasoning_effort: "low",
          include_reasoning: false,
        },
      )) as ChatCompletionResult;
      return toResponse(result.choices?.[0]?.message?.content);
    },
  };
}
