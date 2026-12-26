import { getJson, num, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "weather_archive",
  description:
    "Daily weather that actually happened for a place between two dates. Use it for past weather questions.",
  parameters: {
    type: "OBJECT",
    properties: {
        latitude: { type: "NUMBER", description: "Latitude" },
        longitude: { type: "NUMBER", description: "Longitude" },
        start: { type: "STRING", description: "Start date YYYY-MM-DD" },
        end: { type: "STRING", description: "End date YYYY-MM-DD" }
    },
    required: ["latitude", "longitude", "start", "end"],
  },
};

/** Runs the weather_archive tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const data = (await getJson(
    `https://archive-api.open-meteo.com/v1/archive?latitude=${num(args.latitude)}&longitude=${num(args.longitude)}&start_date=${str(args.start)}&end_date=${str(args.end)}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto`,
  )) as { daily?: unknown } | null;
  return data?.daily ? { daily: data.daily, note: "Celsius, rain in mm" } : { error: "archive unavailable" };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
