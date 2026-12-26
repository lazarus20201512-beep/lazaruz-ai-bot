import { afterEach, describe, expect, it, vi } from "vitest";
import worker, { type Env } from "../src/index";
import { ChatMemory } from "../src/memory";
import { fakeState } from "./support/workers";

interface Sent {
  url: string;
  body: Record<string, unknown>;
}

function setup(providerStatus: number) {
  const objects = new Map<string, ChatMemory>();
  const sent: Sent[] = [];
  vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
    sent.push({ url, body: JSON.parse(init.body) });
    if (url.includes("api.telegram.org")) return Response.json({ result: { message_id: 1 } });
    if (providerStatus !== 200) return new Response("", { status: providerStatus });
    return Response.json({ candidates: [{ content: { parts: [{ text: "<أهلا>" }] } }] });
  });
  const env = {
    CHAT_MEMORY: {
      idFromName: (name: string) => name,
      get: (name: string) => {
        if (!objects.has(name)) objects.set(name, new ChatMemory(fakeState(), {}));
        return objects.get(name);
      },
    },
    AI: {
      run: async () => {
        throw new Error("429 daily free allocation");
      },
    },
    TELEGRAM_BOT_TOKEN: "token",
    TELEGRAM_WEBHOOK_SECRET: "secret",
    GEMINI_MODEL: "m",
    GROQ_MODEL: "m",
    WORKERS_AI_MODEL: "m",
  } as unknown as Env;

  const deliver = async (message: object, secret = "secret") => {
    const tasks: Promise<unknown>[] = [];
    const response = await worker.fetch(
      new Request("https://bot.example/webhook", {
        method: "POST",
        headers: { "x-telegram-bot-api-secret-token": secret },
        body: JSON.stringify(message),
      }),
      env,
      { waitUntil: (task: Promise<unknown>) => tasks.push(task) } as unknown as ExecutionContext,
    );
    await Promise.all(tasks);
    return response.status;
  };
  const replies = () => sent.filter((s) => s.url.endsWith("/sendMessage")).map((s) => s.body.text);
  return { deliver, sent, replies };
}

const chat = (text: string, type = "private") => ({
  message: { text, chat: { id: 7, type }, from: { id: 7, language_code: "ar" } },
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("webhook", () => {
  it("rejects a wrong secret", async () => {
    const bot = setup(200);
    expect(await bot.deliver(chat("hi"), "wrong")).toBe(401);
    expect(bot.sent).toHaveLength(0);
  });

  it("ignores groups and edited messages", async () => {
    const bot = setup(200);
    await bot.deliver(chat("hi", "group"));
    await bot.deliver({ edited_message: chat("hi").message });
    expect(bot.sent).toHaveLength(0);
  });

  it("answers with escaped text", async () => {
    const bot = setup(200);
    await bot.deliver(chat("ازيك"));
    expect(bot.replies()).toEqual(["&lt;أهلا&gt;"]);
  });

  it("says honestly that the quota is exhausted", async () => {
    const bot = setup(429);
    await bot.deliver(chat("ازيك"));
    expect(bot.replies()[0]).toContain("الحصة المجانية خلصت");
  });

  it("rejects long messages without calling a model", async () => {
    const bot = setup(200);
    await bot.deliver(chat("a".repeat(2001)));
    expect(bot.sent).toHaveLength(1);
    expect(bot.replies()[0]).toContain("2000");
  });
});
