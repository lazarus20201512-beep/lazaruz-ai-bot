/** Saved conversations for the web app: one Durable Object holds every chat. */
import { DurableObject } from "cloudflare:workers";

export interface ChatSummary {
  id: string;
  title: string;
  model: string;
  updated: number;
}

export interface StoredMessage {
  role: "user" | "assistant";
  content: string;
  at: number;
}

export class Conversations extends DurableObject {
  private readonly sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as never);
    this.sql = ctx.storage.sql;
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS chats (id TEXT PRIMARY KEY, title TEXT NOT NULL, model TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL)",
    );
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, chat TEXT NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL, at INTEGER NOT NULL)",
    );
  }

  /** Splits a document into overlapping chunks and keeps them for retrieval. */
  async addDocument(chat: string, name: string, text: string): Promise<number> {
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS chunks (id INTEGER PRIMARY KEY AUTOINCREMENT, chat TEXT NOT NULL, doc TEXT NOT NULL, seq INTEGER NOT NULL, body TEXT NOT NULL)",
    );
    const clean = text.replace(/\s+/g, " ").trim();
    const size = 700;
    let seq = 0;
    for (let start = 0; start < clean.length; start += size - 100) {
      const body = clean.slice(start, start + size);
      if (body.length < 40) break;
      this.sql.exec("INSERT INTO chunks (chat, doc, seq, body) VALUES (?, ?, ?, ?)", chat, name, seq, body);
      seq += 1;
      if (seq >= 200) break;
    }
    return seq;
  }

  /** The chunks that share the most words with the question. */
  async retrieve(chat: string, question: string, limit = 3): Promise<{ doc: string; seq: number; body: string }[]> {
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS chunks (id INTEGER PRIMARY KEY AUTOINCREMENT, chat TEXT NOT NULL, doc TEXT NOT NULL, seq INTEGER NOT NULL, body TEXT NOT NULL)",
    );
    const words = question
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word.length > 2)
      .slice(0, 12);
    const rows = this.sql
      .exec("SELECT doc, seq, body FROM chunks WHERE chat = ? LIMIT 400", chat)
      .toArray() as unknown as { doc: string; seq: number; body: string }[];
    if (words.length === 0) return rows.slice(0, limit);
    return rows
      .map((row) => {
        const haystack = row.body.toLowerCase();
        const score = words.reduce((total, word) => total + (haystack.includes(word) ? 1 : 0), 0);
        return { ...row, score };
      })
      .filter((row) => row.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ doc, seq, body }) => ({ doc, seq, body }));
  }

  /** How many conversations exist, for the status page. */
  async count(): Promise<number> {
    const rows = this.sql.exec("SELECT COUNT(*) AS total FROM chats").toArray() as unknown as { total: number }[];
    return rows[0]?.total ?? 0;
  }

  async create(id: string, title: string, model: string): Promise<ChatSummary> {
    const now = Date.now();
    this.sql.exec("INSERT INTO chats (id, title, model, created, updated) VALUES (?, ?, ?, ?, ?)", id, title, model, now, now);
    return { id, title, model, updated: now };
  }

  async list(): Promise<ChatSummary[]> {
    const rows = this.sql
      .exec("SELECT id, title, model, updated FROM chats ORDER BY updated DESC LIMIT 100")
      .toArray() as unknown as ChatSummary[];
    return rows;
  }

  async messages(chat: string): Promise<StoredMessage[]> {
    const rows = this.sql
      .exec("SELECT role, content, at FROM messages WHERE chat = ? ORDER BY id ASC", chat)
      .toArray() as unknown as StoredMessage[];
    return rows;
  }

  async append(chat: string, role: "user" | "assistant", content: string): Promise<void> {
    const now = Date.now();
    this.sql.exec("INSERT INTO messages (chat, role, content, at) VALUES (?, ?, ?, ?)", chat, role, content, now);
    this.sql.exec("UPDATE chats SET updated = ?, title = CASE WHEN title = '' THEN ? ELSE title END WHERE id = ?", now, content.slice(0, 60), chat);
  }

  /** Drops the last assistant answer so the caller can regenerate it. */
  async dropLastAnswer(chat: string): Promise<void> {
    this.sql.exec(
      "DELETE FROM messages WHERE id = (SELECT id FROM messages WHERE chat = ? AND role = 'assistant' ORDER BY id DESC LIMIT 1)",
      chat,
    );
  }

  async setModel(chat: string, model: string): Promise<void> {
    this.sql.exec("UPDATE chats SET model = ?, updated = ? WHERE id = ?", model, Date.now(), chat);
  }

  async remove(chat: string): Promise<void> {
    this.sql.exec("DELETE FROM messages WHERE chat = ?", chat);
    this.sql.exec("DELETE FROM chats WHERE id = ?", chat);
  }
}
