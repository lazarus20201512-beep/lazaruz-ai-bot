import { str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "qr_code",
  description:
    "Builds a QR code image link for text or a URL.",
  parameters: {
    type: "OBJECT",
    properties: {
        text: { type: "STRING", description: "Text or link to encode" }
    },
    required: ["text"],
  },
};

/** Runs the qr_code tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const text = str(args.text).slice(0, 900);
  if (!text) return { error: "nothing to encode" };
  return { url: `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(text)}`, text };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
