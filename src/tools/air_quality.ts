import { getJson, num, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "air_quality",
  description:
    "Air quality right now for coordinates: PM2.5 and the European air quality index.",
  parameters: {
    type: "OBJECT",
    properties: {
        latitude: { type: "NUMBER", description: "Latitude" },
        longitude: { type: "NUMBER", description: "Longitude" }
    },
    required: ["latitude", "longitude"],
  },
};

/** Runs the air_quality tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const data = (await getJson(
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${num(args.latitude)}&longitude=${num(args.longitude)}&current=pm2_5,pm10,european_aqi&timezone=auto`,
  )) as { current?: Record<string, number> } | null;
  if (!data?.current) return { error: "air quality unavailable" };
  return { current: data.current, note: "pm in µg/m³, aqi 0-100+ (higher is worse)" };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
