import { getJson, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "wikidata_lookup",
  description:
    "Finds the Wikidata entity for a thing and its short description.",
  parameters: {
    type: "OBJECT",
    properties: {
        query: { type: "STRING", description: "Thing to look up" },
        language: { type: "STRING", description: "ar or en" }
    },
    required: ["query"],
  },
};

/** Runs the wikidata_lookup tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const language = str(args.language, "ar").startsWith("en") ? "en" : "ar";
  const data = (await getJson(
    `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(str(args.query))}&language=${language}&uselang=${language}&format=json&limit=3`,
  )) as { search?: { id?: string; label?: string; description?: string }[] } | null;
  const items = data?.search ?? [];
  if (items.length === 0) return { error: "nothing found" };
  return { items: items.map((item) => ({ id: item.id, label: item.label, description: item.description })) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
