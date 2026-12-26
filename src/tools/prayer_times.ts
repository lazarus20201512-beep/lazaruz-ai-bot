import { getJson, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "prayer_times",
  description:
    "Prayer times for a city on a date. Use it whenever the user asks about prayer times.",
  parameters: {
    type: "OBJECT",
    properties: {
        city: { type: "STRING", description: "City, for example Cairo" },
        country: { type: "STRING", description: "Country, for example Egypt" },
        date: { type: "STRING", description: "Date DD-MM-YYYY, today when empty" }
    },
    required: ["city"],
  },
};

/** Runs the prayer_times tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const date = str(args.date) || new Date().toISOString().slice(0, 10).split("-").reverse().join("-");
  const data = (await getJson(
    `https://api.aladhan.com/v1/timingsByCity/${encodeURIComponent(date)}?city=${encodeURIComponent(str(args.city, "Cairo"))}&country=${encodeURIComponent(str(args.country, "Egypt"))}&method=5`,
  )) as { data?: { timings?: Record<string, string>; date?: { readable?: string } } } | null;
  if (!data?.data?.timings) return { error: "prayer times unavailable" };
  const t = data.data.timings;
  return {
    date: data.data.date?.readable ?? date,
    Fajr: t.Fajr, Sunrise: t.Sunrise, Dhuhr: t.Dhuhr, Asr: t.Asr, Maghrib: t.Maghrib, Isha: t.Isha,
  };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
