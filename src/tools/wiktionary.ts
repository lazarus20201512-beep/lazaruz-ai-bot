import { getJson, str, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "wiktionary",
  description:
    "Definitions of a word from Wiktionary, with part of speech.",
  parameters: {
    type: "OBJECT",
    properties: {
        word: { type: "STRING", description: "Word to define" },
        language: { type: "STRING", description: "en or ar" }
    },
    required: ["word"],
  },
};

/** Runs the wiktionary tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const language = str(args.language, "en").startsWith("ar") ? "ar" : "en";
  const data = (await getJson(
    `https://${language}.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(str(args.word))}`,
  )) as Record<string, { partOfSpeech?: string; definitions?: { definition?: string }[] }[]> | null;
  if (!data) return { error: "word not found" };
  const entries = Object.values(data).flat().slice(0, 4);
  return {
    word: str(args.word),
    meanings: entries.map((entry) => ({
      partOfSpeech: entry.partOfSpeech,
      definition: (entry.definitions?.[0]?.definition ?? "").replace(/<[^>]+>/g, "").slice(0, 300),
    })),
  };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
