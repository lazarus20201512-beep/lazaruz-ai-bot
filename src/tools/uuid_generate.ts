import type { ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "uuid_generate",
  description:
    "Creates a random UUID v4.",
  parameters: {
    type: "OBJECT",
    properties: {

    },
    required: [],
  },
};

/** Runs the uuid_generate tool. */
export async function run(): Promise<unknown> {
  try {
  return { uuid: crypto.randomUUID() };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
