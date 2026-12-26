import { getJson, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "dns_lookup",
  description:
    "Resolves DNS records for a domain: A, AAAA, MX, TXT, NS or CNAME.",
  parameters: {
    type: "OBJECT",
    properties: {
        name: { type: "STRING", description: "Domain name such as example.com" },
        type: { type: "STRING", description: "Record type, default A" }
    },
    required: ["name"],
  },
};

/** Runs the dns_lookup tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const type = str(args.type, "A").toUpperCase();
  const data = (await getJson(`https://dns.google/resolve?name=${encodeURIComponent(str(args.name))}&type=${encodeURIComponent(type)}`)) as
    | { Status?: number; Answer?: { name?: string; type?: number; data?: string; TTL?: number }[] }
    | null;
  if (!data) return { error: "dns unavailable" };
  return { status: data.Status, answers: (data.Answer ?? []).slice(0, 8) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
