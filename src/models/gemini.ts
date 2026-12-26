import type { ToolDeclaration } from "../tools/types";
import { fitHistory, postJson, toResponse, ProviderError, type ModelProvider } from "./types";

interface ContentPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

/** Attaches the files to the newest user turn, which is the one they belong to. */
function withFiles(
  messages: { role: "user" | "assistant"; content: string }[],
  attachments: { mimeType: string; data: string }[] | undefined,
): { role: "user" | "assistant"; parts: ContentPart[] }[] {
  const files = attachments ?? [];
  let lastUser = -1;
  messages.forEach((message, index) => {
    if (message.role === "user") lastUser = index;
  });
  return messages.map((message, index) => ({
    role: message.role,
    parts:
      index === lastUser && files.length > 0
        ? [
            { text: message.content },
            ...files.map((file) => ({ inlineData: { mimeType: file.mimeType, data: file.data } })),
          ]
        : [{ text: message.content }],
  }));
}

interface GenerateContentResult {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
}

/** Creates the primary provider. */
export function createGemini(apiKey: string, model: string, name = "gemini"): ModelProvider {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  return {
    name,
    async generate({ system, messages, attachments }) {
      const result = (await postJson(
        url,
        { "x-goog-api-key": apiKey },
        {
          systemInstruction: { parts: [{ text: system }] },
          contents: withFiles(fitHistory(messages, 40_000), attachments).map((message) => ({
            role: message.role === "assistant" ? "model" : "user",
            parts: message.parts,
          })),
          generationConfig: { maxOutputTokens: 2048 },
        },
      )) as GenerateContentResult;
      const parts = result.candidates?.[0]?.content?.parts ?? [];
      return toResponse(parts.filter((part) => !part.thought).map((part) => part.text ?? "").join(""));
    },
  };
}

interface ToolPart {
  text?: string;
  thought?: boolean;
  functionCall?: { name?: string; args?: Record<string, unknown> };
}

/**
 * Answers with function calling: the model may ask for a tool, the tool runs,
 * and the answer comes back once the model has what it needs.
 */
export async function geminiWithTools(
  apiKey: string,
  model: string,
  request: { system: string; messages: { role: "user" | "assistant"; content: string }[] },
  tools: ToolDeclaration[],
  run: (name: string, args: Record<string, unknown>) => Promise<unknown>,
  maxRounds = 3,
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const contents: { role: string; parts: unknown[] }[] = withFiles(fitHistory(request.messages, 30_000), undefined).map(
    (message) => ({ role: message.role === "assistant" ? "model" : "user", parts: message.parts }),
  );
  for (let round = 0; round < maxRounds; round += 1) {
    const result = (await postJson(
      url,
      { "x-goog-api-key": apiKey },
      {
        systemInstruction: { parts: [{ text: request.system }] },
        contents,
        tools: [{ functionDeclarations: tools }],
        generationConfig: { maxOutputTokens: 2048 },
      },
    )) as { candidates?: { content?: { parts?: ToolPart[] } }[] };
    const parts = result.candidates?.[0]?.content?.parts ?? [];
    const calls = parts.filter((part) => part.functionCall?.name);
    if (calls.length === 0) {
      const text = parts
        .filter((part) => !part.thought)
        .map((part) => part.text ?? "")
        .join("")
        .trim();
      if (!text) throw new ProviderError("unavailable", 200);
      return text;
    }
    contents.push({ role: "model", parts });
    const responses: { functionResponse: { name: string; response: { result: unknown } } }[] = [];
    for (const call of calls) {
      const name = call.functionCall?.name ?? "";
      const value = await run(name, call.functionCall?.args ?? {});
      responses.push({ functionResponse: { name, response: { result: value } } });
    }
    contents.push({ role: "user", parts: responses });
  }
  throw new ProviderError("unavailable", 200);
}
