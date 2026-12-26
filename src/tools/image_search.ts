import { getJson, str, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "image_search",
  description:
    "Searches Wikimedia Commons for free images of a subject and returns image links.",
  parameters: {
    type: "OBJECT",
    properties: {
        query: { type: "STRING", description: "What to look for" }
    },
    required: ["query"],
  },
};

/** Runs the image_search tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const data = (await getJson(
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(str(args.query))}&gsrlimit=5&prop=imageinfo&iiprop=url&iiurlwidth=800&format=json`,
  )) as { query?: { pages?: Record<string, { title?: string; imageinfo?: { thumburl?: string; url?: string }[] }> } } | null;
  const pages = Object.values(data?.query?.pages ?? {});
  const images = pages.flatMap((page) => {
    const info = page.imageinfo?.[0];
    const url = info?.thumburl ?? info?.url;
    return url ? [{ title: page.title, url }] : [];
  });
  if (images.length === 0) return { error: "no images found" };
  return { images };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
