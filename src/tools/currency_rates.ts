import { getJson, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "currency_rates",
  description:
    "Reference exchange rates for a base currency. Use it for exchange rate questions.",
  parameters: {
    type: "OBJECT",
    properties: {
        base: { type: "STRING", description: "Three letter base currency such as USD" }
    },
    required: [],
  },
};

/** Runs the currency_rates tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const base = str(args.base, "USD").toUpperCase();
  const data = (await getJson(`https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`)) as
    | { rates?: Record<string, number>; time_last_update_utc?: string }
    | null;
  if (!data?.rates) return { error: "rates unavailable" };
  const wanted = ["EGP", "USD", "EUR", "GBP", "SAR", "AED", "KWD", "TRY", "JPY", "CNY", "INR"];
  const rates: Record<string, number> = {};
  for (const code of wanted) if (data.rates[code]) rates[code] = data.rates[code]!;
  return { base, rates, updated: data.time_last_update_utc };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
