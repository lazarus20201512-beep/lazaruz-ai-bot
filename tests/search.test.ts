import { afterEach, describe, expect, it, vi } from "vitest";
import {
  decodeEntities,
  findUrls,
  needsSearch,
  parseNewsFeed,
  parseTavily,
  parseWikiExtract,
  parseWikiSearch,
  searchQuery,
  stripTags,
} from "../src/search";

afterEach(() => {
  vi.unstubAllGlobals();
});

const FEED = `<?xml version="1.0"?><rss><channel>
<item><title>الأهلي يفوز - اليوم السابع</title><link>https://news.example/1</link><pubDate>Thu, 25 Dec 2026 20:00:00 GMT</pubDate></item>
<item><title>Match report &amp; goals</title><link>https://news.example/2</link><pubDate>Thu, 25 Dec 2026 21:00:00 GMT</pubDate></item>
</channel></rss>`;

describe("parseNewsFeed", () => {
  it("reads titles, links and dates", () => {
    const results = parseNewsFeed(FEED);
    expect(results).toHaveLength(2);
    expect(results[0]?.title).toBe("الأهلي يفوز - اليوم السابع");
    expect(results[0]?.url).toBe("https://news.example/1");
    expect(results[1]?.title).toBe("Match report & goals");
    expect(results[1]?.snippet).toContain("Dec 2026");
  });

  it("returns nothing for a feed without items", () => {
    expect(parseNewsFeed("<rss><channel></channel></rss>")).toEqual([]);
  });
});

describe("parseTavily", () => {
  it("maps the API results", () => {
    const results = parseTavily({
      results: [{ title: "First", url: "https://a.test/1", content: "snippet one" }],
    });
    expect(results[0]).toEqual({ title: "First", url: "https://a.test/1", snippet: "snippet one" });
  });

  it("drops entries without a link", () => {
    expect(parseTavily({ results: [{ title: "No link" }] })).toEqual([]);
  });
});

describe("wiki parsing", () => {
  it("builds article links from the search response", () => {
    const results = parseWikiSearch(
      { query: { search: [{ title: "كأس العالم", snippet: "<b>كأس</b> العالم" }] } },
      "ar.wikipedia.org",
    );
    expect(results[0]?.url).toBe("https://ar.wikipedia.org/wiki/%D9%83%D8%A3%D8%B3_%D8%A7%D9%84%D8%B9%D8%A7%D9%84%D9%85");
    expect(results[0]?.snippet).toBe("كأس العالم");
  });

  it("pulls the first extract", () => {
    const text = parseWikiExtract({ query: { pages: { "1": { extract: "مصر دولة عربية." } } } });
    expect(text).toBe("مصر دولة عربية.");
  });
});

describe("text helpers", () => {
  it("decodes entities and strips tags", () => {
    expect(stripTags("<p>a &amp; b</p><script>x</script>")).toBe("a & b x");
    expect(decodeEntities("&lt;tag&gt;")).toBe("<tag>");
  });

  it("finds links in a message", () => {
    expect(findUrls("شوف https://example.com/a?b=1 وكمان http://x.test/y")).toEqual([
      "https://example.com/a?b=1",
      "http://x.test/y",
    ]);
    expect(findUrls("مفيش لينكات هنا")).toEqual([]);
  });

  it("asks for a lookup only when the question is about live things", () => {
    expect(needsSearch("ايه آخر أخبار الأهلي؟")).toBe(true);
    expect(needsSearch("بكام الدولار النهاردة")).toBe(true);
    expect(needsSearch("what is the latest news on the match")).toBe(true);
    expect(needsSearch("اكتبلي كود بايثون يقرا ملف")).toBe(false);
  });

  it("turns a chat message into a short query", () => {
    expect(searchQuery("ايه آخر أخبار الأهلي النهاردة؟")).toBe("الأهلي");
    expect(searchQuery("what is the latest news about the pyramids")).toBe("pyramids");
    expect(searchQuery("https://example.com\nكام سعر الدولار")).toBe("كام سعر الدولار");
  });
});
