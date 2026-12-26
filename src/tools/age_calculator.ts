import { str, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "age_calculator",
  description:
    "Age in years, months and days from a birth date.",
  parameters: {
    type: "OBJECT",
    properties: {
        birth: { type: "STRING", description: "Birth date YYYY-MM-DD" }
    },
    required: ["birth"],
  },
};

/** Runs the age_calculator tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const birth = new Date(`${str(args.birth)}T00:00:00Z`);
  if (Number.isNaN(birth.getTime())) return { error: "bad date" };
  const now = new Date();
  let years = now.getUTCFullYear() - birth.getUTCFullYear();
  let months = now.getUTCMonth() - birth.getUTCMonth();
  let days = now.getUTCDate() - birth.getUTCDate();
  if (days < 0) {
    months -= 1;
    days += new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)).getUTCDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  const totalDays = Math.floor((now.getTime() - birth.getTime()) / 86_400_000);
  return { years, months, days, totalDays };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
