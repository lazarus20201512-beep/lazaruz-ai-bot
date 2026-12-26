import { str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "get_time",
  description:
    "Current date and local time in a time zone. Use it for today, tomorrow or the current time.",
  parameters: {
    type: "OBJECT",
    properties: {
        timezone: { type: "STRING", description: "IANA time zone such as Africa/Cairo" }
    },
    required: ["timezone"],
  },
};

/** Runs the get_time tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const timeZone = str(args.timezone, "Africa/Cairo");
  const now = new Date();
  return {
    timeZone,
    iso: now.toISOString(),
    local: new Intl.DateTimeFormat("en-GB", { timeZone, dateStyle: "full", timeStyle: "short" }).format(now),
  };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
