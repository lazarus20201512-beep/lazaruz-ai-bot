import { describe, expect, it } from "vitest";
import { documentKind, enhancePrompt, fromBase64, imagePrompt, toBase64 } from "../src/media";

describe("imagePrompt", () => {
  it("accepts the /image command", () => {
    expect(imagePrompt("/image a red apple")).toBe("a red apple");
    expect(imagePrompt("/image@lazaruz_bot قط اسود")).toBe("قط اسود");
  });

  it("recognises an Arabic drawing request", () => {
    expect(imagePrompt("ارسم لي صورة قطة على القمر")).toBe("ارسم لي صورة قطة على القمر");
    expect(imagePrompt("صمملي لوجو لشركة")).toBe("صمملي لوجو لشركة");
  });

  it("recognises an English drawing request", () => {
    expect(imagePrompt("draw a picture of a cat")).toBe("draw a picture of a cat");
    expect(imagePrompt("generate an image of a sunset")).toBe("generate an image of a sunset");
  });

  it("leaves ordinary questions alone", () => {
    expect(imagePrompt("ايه معنى الحياة؟")).toBeNull();
    expect(imagePrompt("what is a vector database")).toBeNull();
    expect(imagePrompt("عايز صورة")).toBeNull();
  });
});

describe("documentKind", () => {
  it("treats PDFs as readable documents", () => {
    expect(documentKind("application/pdf", "notes.pdf")).toBe("pdf");
    expect(documentKind(undefined, "notes.PDF")).toBe("pdf");
  });

  it("treats text files as text", () => {
    expect(documentKind("text/plain", "a.txt")).toBe("text");
    expect(documentKind("application/json", "data")).toBe("text");
    expect(documentKind(undefined, "readme.md")).toBe("text");
  });

  it("refuses other kinds", () => {
    expect(documentKind("image/png", "a.png")).toBe("none");
    expect(documentKind("application/zip", "a.zip")).toBe("none");
  });
});

describe("base64", () => {
  it("round trips bytes", () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 255, 65]);
    expect([...fromBase64(toBase64(bytes))]).toEqual([...bytes]);
  });

  it("handles more than one chunk", () => {
    const bytes = new Uint8Array(70_000);
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = index % 256;
    const back = fromBase64(toBase64(bytes));
    expect(back.length).toBe(bytes.length);
    expect(back[69_999]).toBe(69_999 % 256);
  });
});

describe("enhancePrompt", () => {
  it("adds photographic direction to a plain request", () => {
    const prompt = enhancePrompt("قطة زرقا على القمر");
    expect(prompt).toContain("قطة زرقا على القمر");
    expect(prompt).toContain("Photorealistic");
    expect(prompt).toContain("no watermark");
  });

  it("switches direction for logos and illustrations", () => {
    expect(enhancePrompt("لوجو لشركة قهوة")).toContain("vector logo");
    expect(enhancePrompt("anime character with a sword")).toContain("illustration");
    expect(enhancePrompt("3d icon of a rocket")).toContain("3D render");
  });

  it("trims and collapses whitespace", () => {
    expect(enhancePrompt("  a   red  apple ")).toContain("a red apple");
  });
});
