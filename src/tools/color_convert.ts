import { str, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "color_convert",
  description:
    "Converts a colour between hex and rgb.",
  parameters: {
    type: "OBJECT",
    properties: {
        color: { type: "STRING", description: "Hex like #ff8800 or rgb like 255,136,0" }
    },
    required: ["color"],
  },
};

/** Runs the color_convert tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const value = str(args.color).trim();
  const hex = value.match(/^#?([0-9a-f]{6})$/i);
  if (hex?.[1]) {
    const number = parseInt(hex[1], 16);
    return { hex: `#${hex[1].toLowerCase()}`, rgb: [(number >> 16) & 255, (number >> 8) & 255, number & 255] };
  }
  const rgb = value.match(/^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/);
  if (!rgb) return { error: "use #rrggbb or r,g,b" };
  const channels = [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  if (channels.some((channel) => channel > 255)) return { error: "channel over 255" };
  return { rgb: channels, hex: `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}` };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
