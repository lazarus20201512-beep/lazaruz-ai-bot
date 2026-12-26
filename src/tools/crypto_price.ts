import { getJson, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "crypto_price",
  description:
    "Current price of cryptocurrencies in USD and EGP.",
  parameters: {
    type: "OBJECT",
    properties: {
        ids: { type: "STRING", description: "CoinGecko ids separated by commas, such as bitcoin,ethereum" }
    },
    required: ["ids"],
  },
};

/** Runs the crypto_price tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const ids = str(args.ids, "bitcoin").toLowerCase();
  const data = (await getJson(`https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=usd,egp`)) as
    | Record<string, Record<string, number>>
    | null;
  if (!data || Object.keys(data).length === 0) return { error: "price unavailable" };
  return { prices: data };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
