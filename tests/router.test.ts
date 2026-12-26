import { describe, expect, it } from "vitest";
import { fitHistory, ProviderError, type ModelProvider } from "../src/models/types";
import { route, type Attempt } from "../src/router";

const request = { system: "s", messages: [{ role: "user" as const, content: "hi" }] };
const ok = (name: string): ModelProvider => ({ name, generate: async () => ({ text: name }) });
const fail = (name: string, error: Error): ModelProvider => ({
  name,
  generate: async () => {
    throw error;
  },
});

describe("route", () => {
  it("uses the primary when it works", async () => {
    const result = await route([ok("a"), ok("b")], request, () => undefined);
    expect(result).toEqual({ ok: true, text: "a", provider: "a" });
  });

  it("falls back in order on quota errors and reports each attempt", async () => {
    const attempts: Attempt[] = [];
    const chain = [fail("a", new ProviderError("quota", 429)), ok("b")];
    const result = await route(chain, request, (attempt) => attempts.push(attempt));
    expect(result).toMatchObject({ ok: true, provider: "b" });
    expect(attempts.map((a) => [a.provider, a.status])).toEqual([["a", 429], ["b", 200]]);
  });

  it("reports quota only when every provider is out of quota", async () => {
    const quota = new ProviderError("quota", 429);
    const down = new Error("boom");
    expect(await route([fail("a", quota), fail("b", quota)], request, () => undefined)).toEqual({
      ok: false,
      reason: "quota",
    });
    expect(await route([fail("a", quota), fail("b", down)], request, () => undefined)).toEqual({
      ok: false,
      reason: "unavailable",
    });
  });
});

describe("fitHistory", () => {
  it("keeps the newest messages and starts with a user message", () => {
    const messages = [
      { role: "user" as const, content: "x".repeat(50) },
      { role: "assistant" as const, content: "y".repeat(10) },
      { role: "user" as const, content: "z".repeat(10) },
    ];
    expect(fitHistory(messages, 25)).toEqual([messages[2]]);
    expect(fitHistory(messages, 100)).toEqual(messages);
  });
});
