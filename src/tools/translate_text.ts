import { getJson, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "translate_text",
  description:
    "Translates a short text between languages.",
  parameters: {
    type: "OBJECT",
    properties: {
        text: { type: "STRING", description: "Text to translate" },
        from: { type: "STRING", description: "Source language code such as en" },
        to: { type: "STRING", description: "Target language code such as ar" }
    },
    required: ["text", "to"],
  },
};

/** Runs the translate_text tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const from = str(args.from, "en");
  const to = str(args.to, "ar");
  const data = (await getJson(
    `https://api.mymemory.translated.net/get?q=${encodeURIComponent(str(args.text).slice(0, 480))}&langpair=${encodeURIComponent(from)}|${encodeURIComponent(to)}`,
  )) as { responseData?: { translatedText?: string } } | null;
  const translated = data?.responseData?.translatedText;
  return translated ? { from, to, translated } : { error: "translation unavailable" };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
