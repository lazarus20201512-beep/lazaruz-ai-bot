import { getJson, str } from "./types";
import type { ToolDeclaration } from "./types";


export const declaration: ToolDeclaration = {
  name: "openlibrary_search",
  description:
    "Searches books by title, author or subject, and returns editions with author and year.",
  parameters: {
    type: "OBJECT",
    properties: {
        query: { type: "STRING", description: "Book title, author or subject" }
    },
    required: ["query"],
  },
};

/** Runs the openlibrary_search tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const data = (await getJson(`https://openlibrary.org/search.json?q=${encodeURIComponent(str(args.query))}&limit=5`)) as
    | { docs?: { title?: string; author_name?: string[]; first_publish_year?: number; key?: string }[] }
    | null;
  const docs = data?.docs ?? [];
  if (docs.length === 0) return { error: "no books found" };
  return {
    books: docs.map((book) => ({
      title: book.title,
      author: (book.author_name ?? []).slice(0, 2).join(", "),
      year: book.first_publish_year,
      url: book.key ? `https://openlibrary.org${book.key}` : "",
    })),
  };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
