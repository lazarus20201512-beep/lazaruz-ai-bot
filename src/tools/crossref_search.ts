import { getJson, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "crossref_search",
  description:
    "Searches Crossref for published papers and returns titles and DOIs.",
  parameters: {
    type: "OBJECT",
    properties: {
        query: { type: "STRING", description: "Topic or citation" }
    },
    required: ["query"],
  },
};

/** Runs the crossref_search tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const data = (await getJson(
    `https://api.crossref.org/works?query=${encodeURIComponent(str(args.query))}&rows=3&select=title,DOI,issued`,
  )) as { message?: { items?: { title?: string[]; DOI?: string }[] } } | null;
  const items = data?.message?.items ?? [];
  if (items.length === 0) return { error: "nothing found" };
  return {
    papers: items.map((item) => ({ title: (item.title ?? [""])[0], doi: item.DOI, url: item.DOI ? `https://doi.org/${item.DOI}` : "" })),
  };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
