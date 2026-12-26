import { num, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "bill_split",
  description:
    "Splits a bill between people, with an optional tip percentage.",
  parameters: {
    type: "OBJECT",
    properties: {
        total: { type: "NUMBER", description: "Bill total" },
        people: { type: "NUMBER", description: "How many people" },
        tip_percent: { type: "NUMBER", description: "Tip percent, default 0" }
    },
    required: ["total", "people"],
  },
};

/** Runs the bill_split tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const total = num(args.total);
  const people = Math.max(1, Math.trunc(num(args.people, 1)));
  const tip = num(args.tip_percent, 0);
  const grand = total * (1 + tip / 100);
  return {
    total: Math.round(grand * 100) / 100,
    tipAmount: Math.round((grand - total) * 100) / 100,
    perPerson: Math.round((grand / people) * 100) / 100,
    people,
  };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
