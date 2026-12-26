import { str, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "base64_codec",
  description:
    "Encodes text to base64 or decodes base64 back to text.",
  parameters: {
    type: "OBJECT",
    properties: {
        text: { type: "STRING", description: "Text to encode or decode" },
        mode: { type: "STRING", description: "encode or decode" }
    },
    required: ["text"],
  },
};

/** Runs the base64_codec tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const text = str(args.text);
  if (str(args.mode, "encode").toLowerCase().startsWith("d")) {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return { decoded: new TextDecoder().decode(bytes) };
  }
  return { encoded: btoa(String.fromCharCode(...new TextEncoder().encode(text))) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
