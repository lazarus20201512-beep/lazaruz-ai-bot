import { getJson, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "dictionary",
  description:
    "English dictionary meaning, part of speech and example for a word.",
  parameters: {
    type: "OBJECT",
    properties: {
        word: { type: "STRING", description: "English word" }
    },
    required: ["word"],
  },
};

/** Runs the dictionary tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const data = (await getJson(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(str(args.word))}`)) as
    | { word?: string; meanings?: { partOfSpeech?: string; definitions?: { definition?: string; example?: string }[] }[] }[]
    | null;
  const first = Array.isArray(data) ? data[0] : undefined;
  if (!first?.meanings) return { error: "word not found" };
  return {
    word: first.word,
    meanings: first.meanings.slice(0, 3).map((meaning) => ({
      partOfSpeech: meaning.partOfSpeech,
      definitions: (meaning.definitions ?? []).slice(0, 2).map((entry) => entry.definition),
    })),
  };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
