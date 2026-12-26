import { getJson, num, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "public_holidays",
  description:
    "Official public holidays of a country in a year.",
  parameters: {
    type: "OBJECT",
    properties: {
        year: { type: "NUMBER", description: "Year, for example 2026" },
        country: { type: "STRING", description: "Two letter country code such as EG" }
    },
    required: ["country"],
  },
};

/** Runs the public_holidays tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const year = Math.trunc(num(args.year, new Date().getUTCFullYear()));
  const data = (await getJson(`https://date.nager.at/api/v3/PublicHolidays/${year}/${encodeURIComponent(str(args.country, "EG").toUpperCase())}`)) as
    | { date?: string; localName?: string; name?: string }[]
    | null;
  if (!Array.isArray(data) || data.length === 0) return { error: "no holidays found" };
  return { year, holidays: data.slice(0, 20).map((item) => ({ date: item.date, name: item.localName || item.name })) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
