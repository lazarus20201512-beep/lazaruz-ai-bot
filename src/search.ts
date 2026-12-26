import type { Lang } from "./i18n";

/** One result of a web lookup. */
export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

/** What a lookup found, plus the sources that answered. */
export interface Lookup {
  results: SearchResult[];
  notes: string[];
}

const FETCH_TIMEOUT_MS = 7000;
const MAX_PAGE_CHARS = 3500;
const MAX_RESULTS = 5;

const USER_AGENT =
  "Mozilla/5.0 (compatible; MO-AI/1.0; +https://github.com/lazaruz) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";

/** Turns the handful of entities that show up in feeds back into text. */
export function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

/** Drops markup and collapses whitespace. */
export function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

/** Parses the items of a Google News RSS search feed. */
export function parseNewsFeed(xml: string, limit: number = MAX_RESULTS): SearchResult[] {
  const results: SearchResult[] = [];
  for (const item of xml.match(/<item>[\s\S]*?<\/item>/g) ?? []) {
    const title = item.match(/<title>([\s\S]*?)<\/title>/)?.[1];
    const link = item.match(/<link>([\s\S]*?)<\/link>/)?.[1];
    if (!title || !link) continue;
    const date = item.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1];
    const clean = stripTags(title);
    results.push({
      title: clean,
      url: decodeEntities(link.trim()),
      snippet: date ? stripTags(date) : "",
    });
    if (results.length >= limit) break;
  }
  return results;
}

/** Parses the JSON of a MediaWiki search. */
export function parseWikiSearch(json: unknown, host: string, limit = 2): SearchResult[] {
  const items = (json as { query?: { search?: { title?: string; snippet?: string }[] } })?.query?.search ?? [];
  const results: SearchResult[] = [];
  for (const item of items.slice(0, limit)) {
    const title = item.title;
    if (!title) continue;
    results.push({
      title,
      url: `https://${host}/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`,
      snippet: stripTags(item.snippet ?? ""),
    });
  }
  return results;
}

/** Parses a MediaWiki extract response into the first page's plain text. */
export function parseWikiExtract(json: unknown): string {
  const pages = (json as { query?: { pages?: Record<string, { extract?: string }> } })?.query?.pages ?? {};
  for (const page of Object.values(pages)) {
    if (page.extract) return page.extract.replace(/\s+/g, " ").trim().slice(0, 900);
  }
  return "";
}

async function fetchText(url: string, accept: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      headers: { "user-agent": USER_AGENT, accept },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  }
}

/** Current headlines from Google News, which needs no key. */
async function newsSearch(query: string, lang: Lang): Promise<SearchResult[]> {
  const locale =
    lang === "ar" ? "hl=ar&gl=EG&ceid=EG:ar" : "hl=en-US&gl=US&ceid=US:en";
  const xml = await fetchText(
    `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&${locale}`,
    "application/rss+xml, application/xml, text/xml",
  );
  return xml ? parseNewsFeed(xml, 4) : [];
}

/** Current headlines from Bing News, a second keyless feed used when Google News is unreachable. */
async function bingNews(query: string, lang: Lang): Promise<SearchResult[]> {
  const market = lang === "ar" ? "mkt=ar-EG" : "mkt=en-US";
  const xml = await fetchText(
    `https://www.bing.com/news/search?q=${encodeURIComponent(query)}&format=RSS&${market}`,
    "application/rss+xml, application/xml, text/xml",
  );
  return xml ? parseNewsFeed(xml, 4) : [];
}

/** Background facts from Wikipedia, which needs no key. */
async function wikiSearch(query: string, lang: Lang): Promise<{ results: SearchResult[]; extract: string }> {
  const host = lang === "ar" ? "ar.wikipedia.org" : "en.wikipedia.org";
  const found = await fetchText(
    `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=2`,
    "application/json",
  );
  if (!found) return { results: [], extract: "" };
  let results: SearchResult[] = [];
  try {
    results = parseWikiSearch(JSON.parse(found), host);
  } catch {
    return { results: [], extract: "" };
  }
  const first = results[0];
  if (!first) return { results, extract: "" };
  const title = decodeURIComponent(first.url.split("/wiki/")[1] ?? "");
  const page = await fetchText(
    `https://${host}/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&format=json&titles=${encodeURIComponent(title)}`,
    "application/json",
  );
  let extract = "";
  if (page) {
    try {
      extract = parseWikiExtract(JSON.parse(page));
    } catch {
      extract = "";
    }
  }
  return { results, extract };
}

/** Words that add nothing to a search query. */
const STOPWORDS = new Set([
  "ايه",
  "إيه",
  "اي",
  "أي",
  "يعني",
  "قولي",
  "قلي",
  "قوللى",
  "هل",
  "من",
  "في",
  "على",
  "عن",
  "النهاردة",
  "النهارده",
  "دلوقتي",
  "دلوقت",
  "حاليا",
  "حالياً",
  "آخر",
  "اخبار",
  "أخبار",
  "خبر",
  "what",
  "whats",
  "is",
  "are",
  "the",
  "of",
  "and",
  "on",
  "in",
  "a",
  "an",
  "me",
  "about",
  "tell",
  "latest",
  "news",
  "today",
  "current",
  "currently",
]);

/** Turns a chat message into a short query the feeds can answer. */
export function searchQuery(text: string): string {
  const words = text
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((word) => word.length > 1 && !STOPWORDS.has(word.toLowerCase()));
  return words.slice(0, 8).join(" ").trim();
}

/** Parses a Tavily search response. */
export function parseTavily(json: unknown, limit = MAX_RESULTS): SearchResult[] {
  const results = (json as { results?: { title?: string; url?: string; content?: string }[] })?.results ?? [];
  return results.slice(0, limit).flatMap((item) => {
    if (!item.title || !item.url) return [];
    return [{ title: item.title, url: item.url, snippet: (item.content ?? "").slice(0, 400) }];
  });
}

/** Searches with Tavily when a key is configured; the free plan needs no card. */
async function tavilySearch(apiKey: string, query: string): Promise<SearchResult[]> {
  try {
    const response = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ query, max_results: MAX_RESULTS, search_depth: "basic" }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) return [];
    return parseTavily(await response.json());
  } catch {
    return [];
  }
}

/** Runs a lookup over a real search index when a key exists, then keyless sources. */
export async function webSearch(query: string, lang: Lang, tavilyKey?: string): Promise<Lookup> {
  const terms = searchQuery(query) || query.trim().slice(0, 120);
  const notes: string[] = [];
  if (tavilyKey) {
    const tavily = await tavilySearch(tavilyKey, terms);
    if (tavily.length > 0) {
      notes.push("tavily");
      return { results: tavily, notes };
    }
  }
  return keylessSearch(terms, lang, query);
}

/** Runs a keyless lookup over current news and encyclopedic sources. */
async function keylessSearch(terms: string, lang: Lang, query: string): Promise<Lookup> {
  const [google, wiki] = await Promise.all([
    newsSearch(terms, lang).catch(() => []),
    wikiSearch(terms, lang).catch(() => ({ results: [], extract: "" })),
  ]);
  const bing = google.length ? [] : await bingNews(terms, lang).catch(() => []);
  const news = google.length ? google : bing;
  const results: SearchResult[] = [...news, ...wiki.results].slice(0, MAX_RESULTS);
  const notes: string[] = [];
  if (google.length) notes.push("google-news");
  if (bing.length) notes.push("bing-news");
  if (wiki.results.length) notes.push("wikipedia");
  const trimmed = query.trim().slice(0, 300);
  if (wiki.extract) {
    results.push({ title: wiki.results[0]?.title ?? trimmed, url: wiki.results[0]?.url ?? "", snippet: wiki.extract });
  }
  return { results, notes };
}

/** Extracts up to two http(s) links from a message. */
export function findUrls(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s<>"')\]]+/g) ?? [];
  return [...new Set(matches)].slice(0, 2);
}

/** Reads a public page and returns its title and visible text. */
export async function readPage(url: string): Promise<{ title: string; text: string } | null> {
  if (!/^https?:\/\//i.test(url)) return null;
  const html = await fetchText(url, "text/html, application/xhtml+xml, text/plain");
  if (!html) return null;
  const title = stripTags(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? url);
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  const text = stripTags(body).slice(0, MAX_PAGE_CHARS);
  if (text.length < 40) return null;
  return { title, text };
}

/** Whether a message is asking about something that changes, so a lookup helps. */
export function needsSearch(text: string): boolean {
  if (text.length < 6) return false;
  const arabic =
    /النهاردة|النهارده|دلوقتي|دلوقت|حاليا|حالياً|أخبار|اخبار|خبر|سعر|أسعار|اسعار|بكام|بكام|نتيجة|مباراة|ماتش|الدوري|مين كسب|امتى|إمتى|آخر|احدث|أحدث/;
  const english =
    /\b(news|today|tonight|current|currently|latest|price|prices|score|result|who won|weather|released|2026)\b/i;
  return arabic.test(text) || english.test(text);
}
