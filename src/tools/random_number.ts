import { num, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "random_number",
  description:
    "Picks a random integer between two bounds, inclusive.",
  parameters: {
    type: "OBJECT",
    properties: {
        min: { type: "NUMBER", description: "Lowest value, default 1" },
        max: { type: "NUMBER", description: "Highest value, default 100" }
    },
    required: [],
  },
};

/** Runs the random_number tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const low = Math.ceil(num(args.min, 1));
  const high = Math.floor(num(args.max, 100));
  if (high < low) return { error: "max is below min" };
  const span = high - low + 1;
  const buffer = new Uint32Array(1);
  crypto.getRandomValues(buffer);
  return { value: low + (buffer[0]! % span), min: low, max: high };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
