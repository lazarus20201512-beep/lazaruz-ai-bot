import { DurableObject } from "cloudflare:workers";
import { dayKey, type Limits } from "./limits";
import type { ChatMessage } from "./models/types";

/** Number of turns (a question and its answer) kept per chat. */
export const MAX_TURNS = 20;

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

/** Outcome of asking for permission to call a model. */
export type Admission = "ok" | "daily" | "minute";

/** Per chat storage; one extra instance holds the global counters. */
export class ChatMemory extends DurableObject {
  private readonly sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as never);
    this.sql = ctx.storage.sql;
    this.createTables();
  }

  private createTables(): void {
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, role TEXT NOT NULL, content TEXT NOT NULL)",
    );
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS counters (day TEXT NOT NULL, name TEXT NOT NULL, value INTEGER NOT NULL, PRIMARY KEY (day, name))",
    );
    this.sql.exec("CREATE TABLE IF NOT EXISTS hits (at INTEGER NOT NULL)");
  }

  /** Appends one message and drops everything older than the rolling window. */
  async append(message: ChatMessage): Promise<void> {
    this.sql.exec("INSERT INTO messages (role, content) VALUES (?, ?)", message.role, message.content);
    this.sql.exec(
      "DELETE FROM messages WHERE id NOT IN (SELECT id FROM messages ORDER BY id DESC LIMIT ?)",
      MAX_TURNS * 2,
    );
    await this.ctx.storage.setAlarm(Date.now() + RETENTION_MS);
  }

  /** Returns the last turns, oldest first. */
  async history(turns: number = MAX_TURNS): Promise<ChatMessage[]> {
    const rows = this.sql
      .exec("SELECT role, content FROM messages ORDER BY id DESC LIMIT ?", turns * 2)
      .toArray() as unknown as ChatMessage[];
    // Internal markers like [image: ...] must never reach the model as if they were replies.
    return rows.reverse().map(({ role, content }) => ({
      role,
      content: content.replace(/\[[a-z][a-z /-]{1,20}:[^\]]*\]/gi, "").trim(),
    }));
  }

  /** Keeps the last five failures so the status page can show them. */
  async recordError(message: string): Promise<void> {
    this.sql.exec("CREATE TABLE IF NOT EXISTS errors (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, message TEXT NOT NULL)");
    this.sql.exec("INSERT INTO errors (at, message) VALUES (?, ?)", Date.now(), message.slice(0, 200));
    this.sql.exec("DELETE FROM errors WHERE id NOT IN (SELECT id FROM errors ORDER BY id DESC LIMIT 5)");
  }

  /** The newest failures, newest first. */
  async recentErrors(): Promise<{ at: number; message: string }[]> {
    this.sql.exec("CREATE TABLE IF NOT EXISTS errors (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, message TEXT NOT NULL)");
    return this.sql.exec("SELECT at, message FROM errors ORDER BY id DESC LIMIT 5").toArray() as unknown as {
      at: number;
      message: string;
    }[];
  }

  /** Records a user id once and reports whether this is the first time it is seen. */
  async markSeen(userId: number): Promise<boolean> {
    this.sql.exec("CREATE TABLE IF NOT EXISTS seen_users (id INTEGER PRIMARY KEY, at INTEGER NOT NULL)");
    const rows = this.sql.exec("SELECT id FROM seen_users WHERE id = ?", userId).toArray();
    if (rows.length > 0) return false;
    this.sql.exec("INSERT INTO seen_users (id, at) VALUES (?, ?)", userId, Date.now());
    return true;
  }

  /** Clears the conversation but keeps the usage counters. */
  async reset(): Promise<void> {
    this.sql.exec("DELETE FROM messages");
  }

  /** Erases everything stored for this chat. */
  async forget(): Promise<void> {
    await this.ctx.storage.deleteAll();
    this.createTables();
  }

  /** Runs after 30 days without an answered message. */
  override async alarm(): Promise<void> {
    await this.forget();
  }

  /** Checks both caps and counts the request, in one atomic step. */
  async admit(limits: Limits, now: number): Promise<Admission> {
    this.sql.exec("DELETE FROM hits WHERE at <= ?", now - 60_000);
    const recent = this.sql.exec("SELECT COUNT(*) AS total FROM hits").one() as { total: number };
    if (recent.total >= limits.perMinute) return "minute";
    const day = dayKey(now);
    if (this.read(day, "used") >= limits.daily) return "daily";
    this.sql.exec("INSERT INTO hits (at) VALUES (?)", now);
    this.sql.exec("DELETE FROM counters WHERE day < ?", day);
    this.add(day, "used", 1);
    return "ok";
  }

  /** Gives back one daily unit when no model could answer. */
  async refund(now: number): Promise<void> {
    const day = dayKey(now);
    if (this.read(day, "used") > 0) this.add(day, "used", -1);
  }

  /** Returns how many requests were counted today. */
  async usage(now: number): Promise<number> {
    return this.read(dayKey(now), "used");
  }

  /** Increments a global statistic for today. */
  async increment(name: string, now: number): Promise<void> {
    const day = dayKey(now);
    this.sql.exec("DELETE FROM counters WHERE day < ?", day);
    this.add(day, name, 1);
  }

  /** Returns today's global statistics. */
  async stats(now: number): Promise<Record<string, number>> {
    const rows = this.sql
      .exec("SELECT name, value FROM counters WHERE day = ? ORDER BY name", dayKey(now))
      .toArray() as unknown as { name: string; value: number }[];
    return Object.fromEntries(rows.map((row) => [row.name, row.value]));
  }

  private read(day: string, name: string): number {
    const rows = this.sql
      .exec("SELECT value FROM counters WHERE day = ? AND name = ?", day, name)
      .toArray() as unknown as { value: number }[];
    return rows[0]?.value ?? 0;
  }

  private add(day: string, name: string, amount: number): void {
    this.sql.exec(
      "INSERT INTO counters (day, name, value) VALUES (?, ?, ?) ON CONFLICT (day, name) DO UPDATE SET value = value + excluded.value",
      day,
      name,
      amount,
    );
  }
}

/** One row per person who has used the bot, for the owner's /users list. */
export class UserDirectory extends DurableObject {
  private readonly sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as never);
    this.sql = ctx.storage.sql;
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT, username TEXT, lang TEXT, first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL, messages INTEGER NOT NULL DEFAULT 0, last_question TEXT)",
    );
  }

  /** Records a message from a user and reports whether this is the first one ever seen. */
  async touch(user: {
    id: number;
    name?: string;
    username?: string;
    lang?: string;
    question?: string;
  }): Promise<boolean> {
    const now = Date.now();
    const rows = this.sql.exec("SELECT id FROM users WHERE id = ?", user.id).toArray();
    if (rows.length === 0) {
      this.sql.exec(
        "INSERT INTO users (id, name, username, lang, first_seen, last_seen, messages, last_question) VALUES (?, ?, ?, ?, ?, ?, 1, ?)",
        user.id,
        user.name ?? "",
        user.username ?? "",
        user.lang ?? "",
        now,
        now,
        user.question ?? "",
      );
      return true;
    }
    this.sql.exec(
      "UPDATE users SET last_seen = ?, messages = messages + 1, name = COALESCE(NULLIF(?, ''), name), username = COALESCE(NULLIF(?, ''), username), lang = COALESCE(NULLIF(?, ''), lang), last_question = COALESCE(?, last_question) WHERE id = ?",
      now,
      user.name ?? "",
      user.username ?? "",
      user.lang ?? "",
      user.question ?? null,
      user.id,
    );
    return false;
  }

  /** Every known user, newest activity first. */
  async list(): Promise<{ id: number; name: string; username: string; lang: string; messages: number; lastSeen: number; lastQuestion: string }[]> {
    const rows = this.sql
      .exec("SELECT id, name, username, lang, messages, last_seen, last_question FROM users ORDER BY last_seen DESC LIMIT 40")
      .toArray() as unknown as {
      id: number;
      name: string;
      username: string;
      lang: string;
      messages: number;
      last_seen: number;
      last_question: string;
    }[];
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      username: row.username,
      lang: row.lang,
      messages: row.messages,
      lastSeen: row.last_seen,
      lastQuestion: row.last_question,
    }));
  }

  /** How many people the bot has seen. */
  async count(): Promise<number> {
    const rows = this.sql.exec("SELECT COUNT(*) AS total FROM users").toArray() as unknown as { total: number }[];
    return rows[0]?.total ?? 0;
  }
}

/** Requests the bot could not complete, kept until the developer picks them up. */
export class Escalations extends DurableObject {
  private readonly sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as never);
    this.sql = ctx.storage.sql;
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS requests (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, name TEXT, kind TEXT NOT NULL, text TEXT, at INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, image BLOB)",
    );
  }

  /** Queues one failed request and returns its number. */
  async add(entry: { userId: number; name?: string; kind: string; text: string; image?: Uint8Array }): Promise<number> {
    this.sql.exec(
      "INSERT INTO requests (user_id, name, kind, text, at, image) VALUES (?, ?, ?, ?, ?, ?)",
      entry.userId,
      entry.name ?? "",
      entry.kind,
      entry.text.slice(0, 500),
      Date.now(),
      entry.image ?? null,
    );
    const rows = this.sql.exec("SELECT MAX(id) AS id FROM requests").toArray() as unknown as { id: number }[];
    return rows[0]?.id ?? 0;
  }

  /** Open requests, newest first. */
  async list(): Promise<{ id: number; userId: number; name: string; kind: string; text: string; at: number }[]> {
    const rows = this.sql
      .exec("SELECT id, user_id, name, kind, text, at FROM requests WHERE done = 0 ORDER BY id DESC LIMIT 20")
      .toArray() as unknown as { id: number; user_id: number; name: string; kind: string; text: string; at: number }[];
    return rows.map((row) => ({ id: row.id, userId: row.user_id, name: row.name, kind: row.kind, text: row.text, at: row.at }));
  }

  /** Marks one request as handled. */
  async done(id: number): Promise<void> {
    this.sql.exec("UPDATE requests SET done = 1 WHERE id = ?", id);
  }
}
