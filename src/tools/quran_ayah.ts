import { getJson, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "quran_ayah",
  description:
    "Returns a Quran verse by reference such as 2:255, with the surah name.",
  parameters: {
    type: "OBJECT",
    properties: {
        reference: { type: "STRING", description: "Verse reference such as 2:255" }
    },
    required: ["reference"],
  },
};

/** Runs the quran_ayah tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const data = (await getJson(`https://api.alquran.cloud/v1/ayah/${encodeURIComponent(str(args.reference, "2:255"))}`)) as
    | { data?: { text?: string; surah?: { name?: string }; numberInSurah?: number } }
    | null;
  const ayah = data?.data;
  if (!ayah?.text) return { error: "verse not found" };
  return { surah: ayah.surah?.name, number: ayah.numberInSurah, text: ayah.text };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
