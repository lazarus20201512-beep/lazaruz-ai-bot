/** What the bot knows about a YouTube video. */
export interface VideoInfo {
  id: string;
  title: string;
  author: string;
  seconds: number;
  transcript: string;
}

const FETCH_TIMEOUT_MS = 9000;
const MAX_TRANSCRIPT_CHARS = 6000;

const USER_AGENT =
  "Mozilla/5.0 (compatible; MO-AI/1.0; +https://github.com/lazaruz) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";

/** Pulls the video id out of any common YouTube link. */
export function videoId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?(?:[^#]*&)?v=)([A-Za-z0-9_-]{11})/,
    /(?:youtu\.be\/)([A-Za-z0-9_-]{11})/,
    /(?:youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/,
    /(?:youtube\.com\/live\/)([A-Za-z0-9_-]{11})/,
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match?.[1]) return match[1];
  }
  return null;
}

/** Reads title, channel, duration and the caption tracks from the watch page. */
export function parseWatchPage(html: string, id: string): (VideoInfo & { captionUrl: string | null }) | null {
  const raw = html.match(/ytInitialPlayerResponse\s*=\s*(\{[\s\S]*?\});/)?.[1];
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  const details = (data as { videoDetails?: { title?: string; author?: string; lengthSeconds?: string } }).videoDetails;
  if (!details?.title) return null;
  const tracks =
    (data as {
      captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: { baseUrl?: string; languageCode?: string }[] } };
    }).captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  const preferred = tracks.find((track) => track.languageCode?.startsWith("ar")) ?? tracks[0];
  return {
    id,
    title: details.title,
    author: details.author ?? "",
    seconds: Number(details.lengthSeconds ?? 0) || 0,
    transcript: "",
    captionUrl: preferred?.baseUrl ?? null,
  };
}

/** Turns the json3 caption payload into plain text. */
export function parseCaptions(json: unknown): string {
  const events = (json as { events?: { segs?: { utf8?: string }[] }[] }).events ?? [];
  const text = events
    .flatMap((event) => event.segs ?? [])
    .map((seg) => seg.utf8 ?? "")
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  return text.slice(0, MAX_TRANSCRIPT_CHARS);
}

/** Formats a duration the way a person reads it. */
export function formatDuration(seconds: number): string {
  if (!seconds) return "unknown";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`
    : `${minutes}:${String(rest).padStart(2, "0")}`;
}

/** Loads a video's metadata, and its transcript when captions are public. */
/** Reads the public oEmbed card, which survives where the watch page is refused. */
async function oembed(id: string): Promise<{ title: string; author: string } | null> {
  try {
    const response = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`,
      { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) },
    );
    if (!response.ok) {
      console.log(JSON.stringify({ event: "youtube_fetch", step: "oembed", status: response.status }));
      return null;
    }
    const card = (await response.json()) as { title?: string; author_name?: string };
    if (!card.title) return null;
    return { title: card.title, author: card.author_name ?? "" };
  } catch {
    return null;
  }
}

export async function readVideo(id: string): Promise<VideoInfo | null> {
  let html = "";
  try {
    const response = await fetch(`https://www.youtube.com/watch?v=${id}&hl=en`, {
      headers: { "user-agent": USER_AGENT, "accept-language": "en-US,en;q=0.9" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.log(JSON.stringify({ event: "youtube_fetch", step: "watch", status: response.status }));
    } else {
      html = await response.text();
    }
  } catch {
    html = "";
  }
  const parsed = html ? parseWatchPage(html, id) : null;
  if (!parsed) {
    const card = await oembed(id);
    if (!card) return null;
    return { id, title: card.title, author: card.author, seconds: 0, transcript: "" };
  }
  let transcript = "";
  if (parsed.captionUrl) {
    try {
      const response = await fetch(`${parsed.captionUrl}&fmt=json3`, {
        headers: { "user-agent": USER_AGENT },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (response.ok) transcript = parseCaptions(await response.json());
    } catch {
      transcript = "";
    }
  }
  return {
    id: parsed.id,
    title: parsed.title,
    author: parsed.author,
    seconds: parsed.seconds,
    transcript,
  };
}
