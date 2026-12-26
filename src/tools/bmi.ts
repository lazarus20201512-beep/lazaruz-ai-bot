import { num, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "bmi",
  description:
    "Body mass index from weight in kilograms and height in centimetres.",
  parameters: {
    type: "OBJECT",
    properties: {
        weight_kg: { type: "NUMBER", description: "Weight in kilograms" },
        height_cm: { type: "NUMBER", description: "Height in centimetres" }
    },
    required: ["weight_kg", "height_cm"],
  },
};

/** Runs the bmi tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const weight = num(args.weight_kg);
  const height = num(args.height_cm) / 100;
  if (weight <= 0 || height <= 0) return { error: "need weight and height" };
  const bmi = weight / (height * height);
  const band = bmi < 18.5 ? "underweight" : bmi < 25 ? "normal" : bmi < 30 ? "overweight" : "obese";
  return { bmi: Math.round(bmi * 10) / 10, band };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
