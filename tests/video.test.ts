import { describe, expect, it } from "vitest";
import { findVideoLink, wantsDownload } from "../src/video";

describe("findVideoLink", () => {
  it("finds a youtube link inside a sentence", () => {
    expect(findVideoLink("نزل الفيديو ده https://www.youtube.com/watch?v=dQw4w9WgXcQ لو سمحت")).toBe(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    );
    expect(findVideoLink("https://youtu.be/dQw4w9WgXcQ")).toBe("https://youtu.be/dQw4w9WgXcQ");
    expect(findVideoLink("https://www.tiktok.com/@x/video/123")).toContain("tiktok.com");
  });

  it("ignores other links", () => {
    expect(findVideoLink("شوف https://example.com/page")).toBeNull();
    expect(findVideoLink("مفيش لينك")).toBeNull();
  });
});

describe("wantsDownload", () => {
  it("recognises a download request in both languages", () => {
    expect(wantsDownload("نزلي الفيديو ده")).toBe(true);
    expect(wantsDownload("حمّل الفيديو")).toBe(true);
    expect(wantsDownload("download this video")).toBe(true);
    expect(wantsDownload("ابعتلي mp4")).toBe(true);
  });

  it("leaves a summary request alone", () => {
    expect(wantsDownload("لخصلي الفيديو ده")).toBe(false);
  });
});
