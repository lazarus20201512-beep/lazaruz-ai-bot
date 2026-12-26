import { str, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "date_diff",
  description:
    "Number of days between two dates, and the weekday of each.",
  parameters: {
    type: "OBJECT",
    properties: {
        start: { type: "STRING", description: "Start date YYYY-MM-DD" },
        end: { type: "STRING", description: "End date YYYY-MM-DD" }
    },
    required: ["start", "end"],
  },
};

/** Runs the date_diff tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const start = new Date(`${str(args.start)}T00:00:00Z`);
  const end = new Date(`${str(args.end)}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return { error: "bad date" };
  const days = Math.round((end.getTime() - start.getTime()) / 86_400_000);
  const weekday = (date: Date): string => new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(date);
  return { days, startWeekday: weekday(start), endWeekday: weekday(end) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
