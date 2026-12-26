import { str, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "json_format",
  description:
    "Validates and pretty prints a JSON text.",
  parameters: {
    type: "OBJECT",
    properties: {
        text: { type: "STRING", description: "JSON text" }
    },
    required: ["text"],
  },
};

/** Runs the json_format tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const parsed: unknown = JSON.parse(str(args.text));
  return { valid: true, pretty: JSON.stringify(parsed, null, 2).slice(0, 3000) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
