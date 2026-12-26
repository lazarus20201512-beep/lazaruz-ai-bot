import { enhancePrompt } from "./media";

/**
 * Turns the user's words into one detailed English image prompt, so the drawing matches
 * the request without asking the user anything. Falls back to the local template.
 */
export async function expandImagePrompt(
  apiKey: string,
  model: string,
  request: string,
  lang: string,
): Promise<string> {
  const instruction = [
    "You write prompts for an image model.",
    "Rewrite the request as ONE detailed English prompt: subject and action, setting and background, lighting, composition and camera angle, lens or style, colour mood.",
    "Keep every detail the user named. Invent the missing ones yourself; never ask questions.",
    "Answer with the prompt only, no quotes, no explanation, at most 70 words.",
    `The user writes in ${lang === "ar" ? "Egyptian Arabic" : "English"}. Request: ${request.slice(0, 400)}`,
  ].join(" ");
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: instruction }] }],
          generationConfig: { temperature: 0.9, maxOutputTokens: 220 },
        }),
        signal: AbortSignal.timeout(12_000),
      },
    );
    if (!response.ok) return enhancePrompt(request);
    const data = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    };
    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .filter((part) => !part.thought && part.text)
      .map((part) => part.text ?? "")
      .join(" ")
      .trim();
    return text.length >= 20 ? text.slice(0, 900) : enhancePrompt(request);
  } catch {
    return enhancePrompt(request);
  }
}
