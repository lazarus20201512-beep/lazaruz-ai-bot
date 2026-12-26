import { str, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "regex_test",
  description:
    "Tests a regular expression against a text and lists the matches.",
  parameters: {
    type: "OBJECT",
    properties: {
        pattern: { type: "STRING", description: "Regular expression without slashes" },
        text: { type: "STRING", description: "Text to test" },
        flags: { type: "STRING", description: "Flags such as gi" }
    },
    required: ["pattern", "text"],
  },
};

/** Runs the regex_test tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const pattern = str(args.pattern).slice(0, 200);
  const flags = str(args.flags, "g").replace(/[^gimsuy]/g, "").slice(0, 6);
  const expression = new RegExp(pattern, flags.includes("g") ? flags : `${flags}g`);
  const matches = [...str(args.text).slice(0, 5000).matchAll(expression)].slice(0, 10).map((match) => match[0]);
  return { matches, count: matches.length };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
