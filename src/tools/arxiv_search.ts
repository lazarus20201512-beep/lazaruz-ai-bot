import { getText, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "arxiv_search",
  description:
    "Searches arXiv for research papers on a topic.",
  parameters: {
    type: "OBJECT",
    properties: {
        query: { type: "STRING", description: "Topic or keywords" }
    },
    required: ["query"],
  },
};

/** Runs the arxiv_search tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const xml = await getText(
    `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(str(args.query))}&max_results=3`,
  );
  if (!xml) return { error: "arxiv unavailable" };
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];
  return {
    papers: entries.slice(0, 3).map((entry) => ({
      title: (entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "").replace(/\s+/g, " ").trim(),
      id: entry.match(/<id>([\s\S]*?)<\/id>/)?.[1] ?? "",
      published: entry.match(/<published>([\s\S]*?)<\/published>/)?.[1] ?? "",
    })),
  };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
