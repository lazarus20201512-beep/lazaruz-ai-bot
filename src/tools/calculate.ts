import { calculate } from "./helpers";
import { str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "calculate",
  description:
    "Evaluates an arithmetic expression with + - * / % ^ and parentheses.",
  parameters: {
    type: "OBJECT",
    properties: {
        expression: { type: "STRING", description: "Expression such as (1200*0.15)+30" }
    },
    required: ["expression"],
  },
};

/** Runs the calculate tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  return { expression: str(args.expression), result: calculate(str(args.expression)) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
