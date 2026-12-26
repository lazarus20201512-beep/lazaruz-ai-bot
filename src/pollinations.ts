/** Free, key-less image models on Pollinations, tried before Workers AI. */
const POLLINATIONS_BASE = "https://image.pollinations.ai/prompt";

/** Draws a prompt on Pollinations. Returns the image bytes, or null when it cannot. */
export async function pollinationsImage(prompt: string, model = "flux"): Promise<Uint8Array | null> {
  const seed = Math.floor(Math.random() * 1_000_000);
  const url =
    `${POLLINATIONS_BASE}/${encodeURIComponent(prompt.slice(0, 900))}` +
    `?width=1024&height=1024&model=${encodeURIComponent(model)}&nologo=true&seed=${seed}`;
  // The free tier answers 402/429 under a burst, so one short retry recovers most of them.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 2500));
    const image = await fetchPollinations(url);
    if (image) return image;
  }
  return null;
}

async function fetchPollinations(url: string): Promise<Uint8Array | null> {
  try {
    const response = await fetch(url, {
      headers: { accept: "image/jpeg,image/png,image/*" },
      signal: AbortSignal.timeout(45_000),
    });
    if (!response.ok) {
      console.log(JSON.stringify({ event: "pollinations_error", status: response.status }));
      return null;
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    // Pollinations answers with a tiny placeholder when it refuses, so size guards it.
    if (bytes.length < 5_000) return null;
    return bytes;
  } catch (error) {
    const kind = error instanceof Error ? error.message.slice(0, 80) : "unknown";
    console.log(JSON.stringify({ event: "pollinations_error", status: 0, kind }));
    return null;
  }
}
