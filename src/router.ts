import { ProviderError, type ModelProvider, type ModelRequest } from "./models/types";

/** One attempt, safe to log. */
export interface Attempt {
  provider: string;
  status: number;
  latencyMs: number;
}

/** Result of running the fallback chain. */
export type RouteResult =
  | { ok: true; text: string; provider: string }
  | { ok: false; reason: "quota" | "unavailable" };

/** Tries each provider in order until one answers, reporting every attempt. */
export async function route(
  providers: ModelProvider[],
  request: ModelRequest,
  onAttempt: (attempt: Attempt) => void,
): Promise<RouteResult> {
  let allQuota = providers.length > 0;
  for (const provider of providers) {
    const started = Date.now();
    try {
      const { text } = await provider.generate(request);
      onAttempt({ provider: provider.name, status: 200, latencyMs: Date.now() - started });
      return { ok: true, text, provider: provider.name };
    } catch (error) {
      const failure = error instanceof ProviderError ? error : new ProviderError("unavailable", 0);
      if (failure.kind !== "quota") allQuota = false;
      onAttempt({ provider: provider.name, status: failure.status, latencyMs: Date.now() - started });
    }
  }
  return { ok: false, reason: allQuota ? "quota" : "unavailable" };
}
