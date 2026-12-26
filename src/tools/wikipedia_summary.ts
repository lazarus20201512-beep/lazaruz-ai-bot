import { getJson, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "wikipedia_summary",
  description:
    "Short summary of a topic from Wikipedia. Use it for background about people, places, events and things.",
  parameters: {
    type: "OBJECT",
    properties: {
        query: { type: "STRING", description: "Topic to look up" },
        language: { type: "STRING", description: "ar or en" }
    },
    required: ["query"],
  },
};

/** Runs the wikipedia_summary tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const language = str(args.language, "ar").startsWith("en") ? "en" : "ar";
  const host = `${language}.wikipedia.org`;
  const search = (await getJson(
    `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(str(args.query))}&format=json&srlimit=1`,
  )) as { query?: { search?: { title?: string }[] } } | null;
  const title = search?.query?.search?.[0]?.title;
  if (!title) return { error: "nothing found" };
  const page = (await getJson(`https://${host}/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`)) as
    | { extract?: string; content_urls?: { desktop?: { page?: string } } }
    | null;
  return { title, summary: (page?.extract ?? "").slice(0, 900), url: page?.content_urls?.desktop?.page ?? "" };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
