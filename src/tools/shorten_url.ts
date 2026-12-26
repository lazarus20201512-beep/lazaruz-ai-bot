import { getText, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "shorten_url",
  description:
    "Shortens a long link with is.gd.",
  parameters: {
    type: "OBJECT",
    properties: {
        url: { type: "STRING", description: "Link to shorten" }
    },
    required: ["url"],
  },
};

/** Runs the shorten_url tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const url = str(args.url);
  if (!/^https?:\/\//i.test(url)) return { error: "not a link" };
  const short = await getText(`https://is.gd/create.php?format=simple&url=${encodeURIComponent(url)}`);
  if (!short || !/^https?:\/\//.test(short.trim())) return { error: "shortening failed" };
  return { short: short.trim() };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
