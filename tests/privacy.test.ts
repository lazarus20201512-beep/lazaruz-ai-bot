import { describe, expect, it, vi } from "vitest";
import worker, { type Env } from "../src/index";
import { ChatMemory } from "../src/memory";
import { fakeState } from "./support/workers";

interface Sent {
  url: string;
  body: Record<string, unknown>;
}

function setup() {
  const objects = new Map<string, ChatMemory>();
  const sent: Sent[] = [];
  vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
    sent.push({ url, body: JSON.parse(init.body) });
    if (url.includes("api.telegram.org")) return Response.json({ result: { message_id: 1 } });
    return Response.json({ candidates: [{ content: { parts: [{ text: "<ok>" }] } }] });
  });
  const env = {
    CHAT_MEMORY: {
      idFromName: (name: string) => name,
      get: (name: string) => {
        if (!objects.has(name)) objects.set(name, new ChatMemory(fakeState(), {}));
        return objects.get(name);
      },
    },
    AI: { run: async () => ({}) },
    TELEGRAM_BOT_TOKEN: "token",
    TELEGRAM_WEBHOOK_SECRET: "secret",
    GEMINI_MODEL: "m",
    GROQ_MODEL: "m",
    WORKERS_AI_MODEL: "m",
  } as unknown as Env;

  const deliver = async (message: object) => {
    const tasks: Promise<unknown>[] = [];
    const response = await worker.fetch(
      new Request("https://bot.example/webhook", {
        method: "POST",
        headers: { "x-telegram-bot-api-secret-token": "secret" },
        body: JSON.stringify(message),
      }),
      env,
      { waitUntil: (task: Promise<unknown>) => tasks.push(task) } as unknown as ExecutionContext,
    );
    await Promise.all(tasks);
    return response.status;
  };

  const replies = () => sent.filter((s) => s.url.endsWith("/sendMessage")).map((s) => String(s.body.text));
  return { deliver, replies, env };
}

const command = (text: string) => ({
  message: { text, chat: { id: 7, type: "private" }, from: { id: 7, language_code: "ar" } },
});

describe("privacy policy", () => {
  it("serves the page in both languages", async () => {
    const { env } = setup();
    const response = await worker.fetch(
      new Request("https://bot.example/privacy"),
      env,
      { waitUntil: () => undefined } as unknown as ExecutionContext,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    const body = await response.text();
    expect(body).toContain("سياسة الخصوصية");
    expect(body).toContain("Privacy Policy");
    expect(body).toContain("امسح بياناتي");
  });

  it("answers /privacy with the link", async () => {
    const { deliver, replies } = setup();
    expect(await deliver(command("/privacy"))).toBe(200);
    const text = replies().join("\n");
    expect(text).toContain("https://lazaruz-ai-bot.lazaruz.workers.dev/privacy");
  });

  it("lists /privacy in the help text", async () => {
    const { deliver, replies } = setup();
    await deliver(command("/help"));
    expect(replies().join("\n")).toContain("/privacy");
  });
});
