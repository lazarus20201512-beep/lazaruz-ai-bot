import { getJson, num, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "get_weather",
  description:
    "Current weather and a three day forecast for a city or coordinates. Use it for any weather, temperature, rain or wind question.",
  parameters: {
    type: "OBJECT",
    properties: {
        city: { type: "STRING", description: "City name, for example Cairo or المنصورة" },
        latitude: { type: "NUMBER", description: "Latitude if known" },
        longitude: { type: "NUMBER", description: "Longitude if known" }
    },
    required: [],
  },
};

/** Runs the get_weather tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  let latitude = num(args.latitude, Number.NaN);
  let longitude = num(args.longitude, Number.NaN);
  let place = str(args.city);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    const found = (await getJson(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(place || "Cairo")}&count=1&language=ar`,
    )) as { results?: { latitude?: number; longitude?: number; name?: string; country?: string }[] } | null;
    const first = found?.results?.[0];
    if (!first?.latitude || !first.longitude) return { error: "place not found" };
    latitude = first.latitude;
    longitude = first.longitude;
    place = [first.name, first.country].filter(Boolean).join(", ");
  }
  const data = (await getJson(
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=3`,
  )) as { current?: Record<string, number>; daily?: unknown } | null;
  if (!data?.current) return { error: "weather unavailable" };
  return { place, current: data.current, daily: data.daily, note: "Celsius, wind km/h" };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
