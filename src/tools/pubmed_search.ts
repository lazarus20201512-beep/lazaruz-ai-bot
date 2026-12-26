import { getJson, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "pubmed_search",
  description:
    "Searches PubMed for medical papers and returns their PubMed ids.",
  parameters: {
    type: "OBJECT",
    properties: {
        query: { type: "STRING", description: "Medical topic" }
    },
    required: ["query"],
  },
};

/** Runs the pubmed_search tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const data = (await getJson(
    `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(str(args.query))}&retmode=json&retmax=5&sort=relevance`,
  )) as { esearchresult?: { count?: string; idlist?: string[] } } | null;
  const ids = data?.esearchresult?.idlist ?? [];
  if (ids.length === 0) return { error: "nothing found" };
  return {
    total: data?.esearchresult?.count,
    ids,
    links: ids.map((id) => `https://pubmed.ncbi.nlm.nih.gov/${id}/`),
  };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
