import { str, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "timezone_convert",
  description:
    "Converts a date and time from one time zone to another.",
  parameters: {
    type: "OBJECT",
    properties: {
        datetime: { type: "STRING", description: "Local date and time as YYYY-MM-DD HH:MM" },
        from: { type: "STRING", description: "Source IANA zone" },
        to: { type: "STRING", description: "Target IANA zone" }
    },
    required: ["datetime", "from", "to"],
  },
};

/** Runs the timezone_convert tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const parts = str(args.datetime).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/);
  if (!parts) return { error: "use YYYY-MM-DD HH:MM" };
  const from = str(args.from, "UTC");
  const to = str(args.to, "Africa/Cairo");
  const naive = Date.parse(`${parts[1]}-${parts[2]}-${parts[3]}T${parts[4]}:${parts[5]}:00Z`);
  const offsetOf = (zone: string, at: number): number => {
    const text = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortOffset" }).format(new Date(at));
    const match = text.match(/GMT([+-]\d{1,2})(?::(\d{2}))?/);
    if (!match) return 0;
    return Number(match[1]) * 60 + (match[1]!.startsWith("-") ? -1 : 1) * Number(match[2] ?? 0);
  };
  const utc = naive - offsetOf(from, naive) * 60_000;
  const local = new Intl.DateTimeFormat("en-GB", {
    timeZone: to,
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date(utc));
  return { from, to, converted: local };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
