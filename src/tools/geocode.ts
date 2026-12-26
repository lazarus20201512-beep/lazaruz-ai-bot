import { getJson, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "geocode",
  description:
    "Coordinates and full address of a place name.",
  parameters: {
    type: "OBJECT",
    properties: {
        query: { type: "STRING", description: "Place name or address" }
    },
    required: ["query"],
  },
};

/** Runs the geocode tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const data = (await getJson(
    `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(str(args.query))}&format=json&limit=3&accept-language=ar`,
  )) as { lat?: string; lon?: string; display_name?: string }[] | null;
  if (!Array.isArray(data) || data.length === 0) return { error: "place not found" };
  return {
    places: data.slice(0, 3).map((item) => ({ name: item.display_name, latitude: Number(item.lat), longitude: Number(item.lon) })),
  };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
