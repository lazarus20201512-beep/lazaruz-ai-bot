import { afterEach, describe, expect, it, vi } from "vitest";
import { TOOL_DECLARATIONS, TOOLS, runTool } from "../src/tools";
import { calculate, convertUnits } from "../src/tools/helpers";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("registry", () => {
  it("exposes every tool with a unique name and a usable declaration", () => {
    expect(TOOLS.length).toBeGreaterThanOrEqual(20);
    const names = TOOLS.map((tool) => tool.declaration.name);
    expect(new Set(names).size).toBe(names.length);
    for (const tool of TOOLS) {
      expect(tool.declaration.description.length).toBeGreaterThan(20);
      expect(tool.declaration.parameters.type).toBe("OBJECT");
      expect(typeof tool.run).toBe("function");
    }
    expect(TOOL_DECLARATIONS.length).toBe(TOOLS.length);
  });

  it("answers with an error for an unknown tool", async () => {
    await expect(runTool("nope", {})).resolves.toEqual({ error: "unknown tool nope" });
  });
});

describe("calculate", () => {
  it("handles precedence, powers and parentheses", () => {
    expect(calculate("2+3*4")).toBe(14);
    expect(calculate("(2+3)*4")).toBe(20);
    expect(calculate("2^3^2")).toBe(512);
    expect(calculate("-5+10")).toBe(5);
    expect(calculate("10%3")).toBe(1);
  });

  it("rejects junk", () => {
    expect(() => calculate("2+")).toThrow();
    expect(() => calculate("abc")).toThrow();
  });
});

describe("convertUnits", () => {
  it("converts length, mass and temperature", () => {
    expect(convertUnits(1, "km", "mi")).toBeCloseTo(0.621371, 4);
    expect(convertUnits(1, "kg", "lb")).toBeCloseTo(2.20462, 4);
    expect(convertUnits(100, "c", "f")).toBeCloseTo(212, 4);
    expect(convertUnits(32, "f", "c")).toBeCloseTo(0, 4);
  });

  it("refuses mixed families", () => {
    expect(() => convertUnits(1, "km", "kg")).toThrow();
  });
});

describe("network tools with a stubbed endpoint", () => {
  it("reads currency rates", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json({ rates: { EGP: 47.5, USD: 1, EUR: 0.9 }, time_last_update_utc: "now" }),
    );
    const value = (await runTool("currency_rates", { base: "USD" })) as { base: string; rates: Record<string, number> };
    expect(value.base).toBe("USD");
    expect(value.rates.EGP).toBe(47.5);
  });

  it("reads prayer times", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json({ data: { timings: { Fajr: "05:16", Dhuhr: "11:56", Isha: "18:40" }, date: { readable: "26 Dec 2026" } } }),
    );
    const value = (await runTool("prayer_times", { city: "Cairo" })) as { Fajr: string; Isha: string };
    expect(value.Fajr).toBe("05:16");
    expect(value.Isha).toBe("18:40");
  });

  it("reports a failure instead of throwing", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 500 }));
    const value = (await runTool("crypto_price", { ids: "bitcoin" })) as { error?: string };
    expect(value.error).toBeTruthy();
  });

  it("builds a qr link without calling anything", async () => {
    const value = (await runTool("qr_code", { text: "hello" })) as { url: string };
    expect(value.url).toContain("api.qrserver.com");
    expect(value.url).toContain("hello");
  });
});
