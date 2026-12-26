import { describe, expect, it } from "vitest";
import { shouldEscalate } from "../src/index";

describe("shouldEscalate", () => {
  it("sends a PDF to the larger model", () => {
    expect(shouldEscalate("اقرا ده", [{ mimeType: "application/pdf", data: "" }])).toBe(true);
  });

  it("sends long questions to the larger model", () => {
    expect(shouldEscalate("ا".repeat(401), [])).toBe(true);
    expect(shouldEscalate("سؤال قصير", [])).toBe(false);
  });

  it("escalates when the user asks to think or to review code", () => {
    expect(shouldEscalate("فكر في المشكلة دي", [])).toBe(true);
    expect(shouldEscalate("راجع الكود ده", [])).toBe(true);
    expect(shouldEscalate("think about this tradeoff", [])).toBe(true);
    expect(shouldEscalate("ايه الطقس", [])).toBe(false);
  });
});
