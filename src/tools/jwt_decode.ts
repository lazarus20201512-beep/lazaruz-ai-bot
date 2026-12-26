import { str, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "jwt_decode",
  description:
    "Decodes the header and payload of a JWT without verifying it.",
  parameters: {
    type: "OBJECT",
    properties: {
        token: { type: "STRING", description: "The JWT" }
    },
    required: ["token"],
  },
};

/** Runs the jwt_decode tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const parts = str(args.token).split(".");
  if (parts.length < 2) return { error: "not a jwt" };
  const decode = (part: string): unknown => {
    const padded = part.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
    return JSON.parse(binary);
  };
  return { header: decode(parts[0]!), payload: decode(parts[1]!), note: "signature not verified" };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
