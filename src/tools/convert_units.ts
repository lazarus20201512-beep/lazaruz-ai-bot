import { convertUnits } from "./helpers";
import { num, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "convert_units",
  description:
    "Converts between units of length, mass, temperature, volume or speed.",
  parameters: {
    type: "OBJECT",
    properties: {
        value: { type: "NUMBER", description: "Value to convert" },
        from: { type: "STRING", description: "Unit such as km, mi, kg, lb, c, f, l, ml, kmh, mph" },
        to: { type: "STRING", description: "Unit to convert to" }
    },
    required: ["value", "from", "to"],
  },
};

/** Runs the convert_units tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const value = num(args.value);
  const from = str(args.from).toLowerCase();
  const to = str(args.to).toLowerCase();
  return { value, from, to, result: convertUnits(value, from, to) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
