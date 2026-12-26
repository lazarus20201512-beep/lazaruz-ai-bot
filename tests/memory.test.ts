import { describe, expect, it } from "vitest";
import { ChatMemory, MAX_TURNS } from "../src/memory";
import { fakeState } from "./support/workers";

const limits = { daily: 3, perMinute: 2 };
const noon = Date.UTC(2027, 0, 10, 12);
const create = () => new ChatMemory(fakeState(), {});

describe("usage counter", () => {
  it("enforces the per minute cap, then the daily cap, then resets next day", async () => {
    const memory = create();
    expect(await memory.admit(limits, noon)).toBe("ok");
    expect(await memory.admit(limits, noon + 1000)).toBe("ok");
    expect(await memory.admit(limits, noon + 2000)).toBe("minute");
    expect(await memory.admit(limits, noon + 70_000)).toBe("ok");
    expect(await memory.admit(limits, noon + 140_000)).toBe("daily");
    expect(await memory.usage(noon)).toBe(3);
    expect(await memory.admit(limits, noon + 86_400_000)).toBe("ok");
  });

  it("refunds a failed request and survives /reset", async () => {
    const memory = create();
    await memory.admit(limits, noon);
    await memory.admit(limits, noon);
    await memory.refund(noon);
    await memory.reset();
    expect(await memory.usage(noon)).toBe(1);
  });
});

describe("conversation memory", () => {
  it("keeps the last 20 turns in order and can forget them", async () => {
    const memory = create();
    for (let index = 0; index < MAX_TURNS * 2 + 4; index += 1) {
      await memory.append({ role: index % 2 ? "assistant" : "user", content: String(index) });
    }
    const history = await memory.history();
    expect(history).toHaveLength(MAX_TURNS * 2);
    expect(history[0]?.content).toBe("4");
    await memory.forget();
    expect(await memory.history()).toEqual([]);
  });
});
