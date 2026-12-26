import { str, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "text_stats",
  description:
    "Counts characters, words and lines of a text and estimates reading time.",
  parameters: {
    type: "OBJECT",
    properties: {
        text: { type: "STRING", description: "Text to measure" }
    },
    required: ["text"],
  },
};

/** Runs the text_stats tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const text = str(args.text);
  const words = text.split(/\s+/).filter(Boolean).length;
  return {
    characters: text.length,
    words,
    lines: text.split("\n").length,
    readingMinutes: Math.max(1, Math.round(words / 200)),
  };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
