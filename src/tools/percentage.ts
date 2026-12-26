import { num, str, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "percentage",
  description:
    "Percentage maths: a share of a number, or the change between two numbers.",
  parameters: {
    type: "OBJECT",
    properties: {
        mode: { type: "STRING", description: "share or change" },
        value: { type: "NUMBER", description: "The number, or the old value for change" },
        percent: { type: "NUMBER", description: "Percent for share mode" },
        newValue: { type: "NUMBER", description: "New value for change mode" }
    },
    required: [],
  },
};

/** Runs the percentage tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  if (str(args.mode, "share").startsWith("c")) {
    const oldValue = num(args.value);
    const newValue = num(args.newValue);
    if (oldValue === 0) return { error: "old value is zero" };
    const change = ((newValue - oldValue) / Math.abs(oldValue)) * 100;
    return { changePercent: Math.round(change * 100) / 100, direction: change >= 0 ? "up" : "down" };
  }
  const value = num(args.value);
  const percent = num(args.percent);
  return { result: Math.round(value * percent) / 100, formula: `${percent}% of ${value}` };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
