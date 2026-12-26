import { describe, expect, it } from "vitest";
import { escapeHtml, splitMessage } from "../src/telegram";

describe("splitMessage", () => {
  it("leaves short text alone", () => {
    expect(splitMessage("hello")).toEqual(["hello"]);
  });

  it("keeps every chunk within the limit without losing words", () => {
    const text = "word ".repeat(3000).trim();
    const chunks = splitMessage(text);
    expect(chunks.every((chunk) => chunk.length <= 4096)).toBe(true);
    expect(chunks.join(" ")).toBe(text);
  });

  it("does not cut an emoji in half", () => {
    const text = "a" + "😀".repeat(10);
    const chunks = splitMessage(text, 6);
    expect(chunks.join("")).toBe(text);
    expect(chunks.every((chunk) => !/\p{Surrogate}/u.test(chunk))).toBe(true);
  });
});

describe("escapeHtml", () => {
  it("escapes markup", () => {
    expect(escapeHtml("<b>&</b>")).toBe("&lt;b&gt;&amp;&lt;/b&gt;");
  });
});
