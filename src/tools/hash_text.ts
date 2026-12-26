import { str, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "hash_text",
  description:
    "Computes a SHA-256 hash of a text, in hex.",
  parameters: {
    type: "OBJECT",
    properties: {
        text: { type: "STRING", description: "Text to hash" }
    },
    required: ["text"],
  },
};

/** Runs the hash_text tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const data = new TextEncoder().encode(str(args.text));
  const digest = await crypto.subtle.digest("SHA-256", data);
  const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return { sha256: hex };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
