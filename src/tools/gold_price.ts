import { getJson, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "gold_price",
  description:
    "Gold and silver spot price in US dollars per ounce.",
  parameters: {
    type: "OBJECT",
    properties: {

    },
    required: [],
  },
};

/** Runs the gold_price tool. */
export async function run(): Promise<unknown> {
  try {
  const gold = (await getJson("https://api.gold-api.com/price/XAU")) as { price?: number; updatedAt?: string } | null;
  const silver = (await getJson("https://api.gold-api.com/price/XAG")) as { price?: number } | null;
  if (!gold?.price) return { error: "price unavailable" };
  return { gold_usd_per_ounce: gold.price, silver_usd_per_ounce: silver?.price ?? null, updated: gold.updatedAt };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
