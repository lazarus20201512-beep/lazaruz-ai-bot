import { getJson, num, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "sunrise_sunset",
  description:
    "Sunrise and sunset times for a place today.",
  parameters: {
    type: "OBJECT",
    properties: {
        latitude: { type: "NUMBER", description: "Latitude" },
        longitude: { type: "NUMBER", description: "Longitude" }
    },
    required: ["latitude", "longitude"],
  },
};

/** Runs the sunrise_sunset tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const data = (await getJson(
    `https://api.open-meteo.com/v1/forecast?latitude=${num(args.latitude)}&longitude=${num(args.longitude)}&daily=sunrise,sunset&timezone=auto&forecast_days=1`,
  )) as { daily?: { sunrise?: string[]; sunset?: string[] } } | null;
  const daily = data?.daily;
  if (!daily?.sunrise?.[0]) return { error: "sun times unavailable" };
  return { sunrise: daily.sunrise[0], sunset: daily.sunset?.[0] ?? "" };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
