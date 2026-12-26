import { describe, expect, it } from "vitest";
import { formatDuration, parseCaptions, parseWatchPage, videoId } from "../src/youtube";

describe("videoId", () => {
  it("reads every common link shape", () => {
    expect(videoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(videoId("https://youtu.be/dQw4w9WgXcQ?t=30")).toBe("dQw4w9WgXcQ");
    expect(videoId("https://www.youtube.com/shorts/abcdefghijk")).toBe("abcdefghijk");
    expect(videoId("https://www.youtube.com/live/abcdefghijk")).toBe("abcdefghijk");
    expect(videoId("https://m.youtube.com/watch?app=desktop&v=dQw4w9WgXcQ&feature=share")).toBe("dQw4w9WgXcQ");
  });

  it("ignores other links", () => {
    expect(videoId("https://example.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(videoId("https://youtube.com/")).toBeNull();
  });
});

const PAGE = `<html><script>var ytInitialPlayerResponse = {"videoDetails":{"title":"Test video","author":"Channel name","lengthSeconds":"213"},"captions":{"playerCaptionsTracklistRenderer":{"captionTracks":[{"baseUrl":"https://www.youtube.com/api/timedtext?v=x&lang=en","languageCode":"en"}]}}};</script></html>`;

describe("parseWatchPage", () => {
  it("reads title, channel, duration and the caption track", () => {
    const parsed = parseWatchPage(PAGE, "dQw4w9WgXcQ");
    expect(parsed?.title).toBe("Test video");
    expect(parsed?.author).toBe("Channel name");
    expect(parsed?.seconds).toBe(213);
    expect(parsed?.captionUrl).toContain("timedtext");
  });

  it("returns null when the page has no player data", () => {
    expect(parseWatchPage("<html>blocked</html>", "x")).toBeNull();
  });
});

describe("parseCaptions", () => {
  it("joins the caption segments", () => {
    const json = { events: [{ segs: [{ utf8: "hello " }, { utf8: "world" }] }, { segs: [{ utf8: " again" }] }] };
    expect(parseCaptions(json)).toBe("hello world again");
  });

  it("returns an empty string when there are no captions", () => {
    expect(parseCaptions({})).toBe("");
  });
});

describe("formatDuration", () => {
  it("formats minutes and hours", () => {
    expect(formatDuration(213)).toBe("3:33");
    expect(formatDuration(3725)).toBe("1:02:05");
    expect(formatDuration(0)).toBe("unknown");
  });
});
