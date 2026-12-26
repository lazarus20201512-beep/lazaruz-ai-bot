import { getJson, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "ip_info",
  description:
    "Location, network and ISP of an IP address.",
  parameters: {
    type: "OBJECT",
    properties: {
        ip: { type: "STRING", description: "IPv4 address" }
    },
    required: ["ip"],
  },
};

/** Runs the ip_info tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const data = (await getJson(`http://ip-api.com/json/${encodeURIComponent(str(args.ip))}?fields=status,country,regionName,city,isp,org,timezone,query`)) as
    | Record<string, unknown>
    | null;
  if (!data || data.status !== "success") return { error: "ip lookup failed" };
  return data;
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
