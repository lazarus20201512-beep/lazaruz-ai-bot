/** Talks to the small yt-dlp service that resolves video links. */

const SERVICE_TIMEOUT_MS = 120_000;

/** A resolved video, ready to be sent to Telegram. */
export interface ResolvedVideo {
  title: string;
  sizeMb: number;
  directUrl: string;
}

/** Finds the first link in a message that looks like a video page. */
export function findVideoLink(text: string): string | null {
  const links = text.match(/https?:\/\/[^\s<>")\]]+/g) ?? [];
  for (const link of links) {
    if (/(?:youtube\.com|youtu\.be|vimeo\.com|tiktok\.com|facebook\.com|fb\.watch|instagram\.com|x\.com|twitter\.com|dailymotion\.com)/i.test(link)) {
      return link;
    }
  }
  return null;
}

/** Whether the user is asking to download rather than to summarise. */
export function wantsDownload(text: string): boolean {
  return /(?:نزل|نزّل|تنزيل|حمّل|حمل|download|save it|mp4)/i.test(text);
}

/** Encodes each path segment, so titles with spaces or Arabic still form a valid URL. */
function encodePath(path: string): string {
  return path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

/** Pings the helper so a sleeping free instance wakes before the real request. */
async function warmUp(baseUrl: string, key: string): Promise<void> {
  try {
    await fetch(`${baseUrl.replace(/\/$/, "")}/health`, {
      headers: { "x-api-key": key },
      signal: AbortSignal.timeout(70_000),
    });
  } catch {
    // A failed warm-up only means the next request is slow.
  }
}

/** Asks the service to resolve and fetch the video, returning its link on the service. */
export type VideoFailure = "unsupported" | "too_big" | "login";

export async function resolveVideo(
  baseUrl: string,
  key: string,
  link: string,
): Promise<ResolvedVideo | VideoFailure | null> {
  const base = baseUrl.replace(/\/$/, "");
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt > 0) await warmUp(base, key);
    try {
      const response = await fetch(`${base}/video?url=${encodeURIComponent(link)}`, {
        headers: { "x-api-key": key },
        signal: AbortSignal.timeout(SERVICE_TIMEOUT_MS),
      });
      if (response.status === 413) return "too_big";
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        console.log(JSON.stringify({ event: "video_failed", status: response.status, detail: detail.slice(0, 160) }));
        const needsLogin = /login|cookie|private|sign in|rate.?limit|authentic/i.test(detail);
        if (needsLogin) return "login";
        // A 5xx means the helper itself failed, which is worth an escalation, not a "bad link".
        if (response.status >= 500) {
          if (attempt === 0) continue;
          return null;
        }
        return "unsupported";
      }
      const data = (await response.json()) as { title?: string; size_mb?: number; path?: string };
      if (!data.path) return null;
      return {
        title: data.title ?? "video",
        sizeMb: data.size_mb ?? 0,
        directUrl: `${base}${encodePath(data.path)}?key=${encodeURIComponent(key)}`,
      };
    } catch {
      if (attempt === 1) return null;
    }
  }
  return null;
}


/** Speaks the text on the helper service with edge-tts (Arabic and English). */
export async function speakRemote(
  baseUrl: string,
  key: string,
  text: string,
  lang: string,
): Promise<Uint8Array | null> {
  try {
    const url = `${baseUrl.replace(/\/$/, "")}/tts?lang=${encodeURIComponent(lang)}&text=${encodeURIComponent(text.slice(0, 900))}`;
    const response = await fetch(url, {
      headers: { "x-api-key": key },
      signal: AbortSignal.timeout(45_000),
    });
    if (!response.ok) {
      console.log(JSON.stringify({ event: "tts_remote_error", status: response.status }));
      return null;
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    return bytes.length > 1_000 ? bytes : null;
  } catch {
    console.log(JSON.stringify({ event: "tts_remote_error", status: 0 }));
    return null;
  }
}
