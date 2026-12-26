import { num, type ToolDeclaration } from "./types";

export const declaration: ToolDeclaration = {
  name: "http_status",
  description:
    "Explains an HTTP status code.",
  parameters: {
    type: "OBJECT",
    properties: {
        code: { type: "NUMBER", description: "Status code such as 404" }
    },
    required: ["code"],
  },
};

/** Runs the http_status tool. */
export async function run(args: Record<string, unknown>): Promise<unknown> {
  try {
  const known: Record<number, string> = {
    200: "OK", 201: "Created", 204: "No Content", 301: "Moved Permanently", 302: "Found",
    304: "Not Modified", 400: "Bad Request", 401: "Unauthorized", 403: "Forbidden",
    404: "Not Found", 405: "Method Not Allowed", 408: "Request Timeout", 409: "Conflict",
    410: "Gone", 418: "I'm a teapot", 422: "Unprocessable Entity", 429: "Too Many Requests",
    500: "Internal Server Error", 501: "Not Implemented", 502: "Bad Gateway",
    503: "Service Unavailable", 504: "Gateway Timeout",
  };
  const code = Math.trunc(num(args.code));
  const meaning = known[code];
  if (!meaning) return { error: "unknown code" };
  const family = code < 300 ? "success" : code < 400 ? "redirect" : code < 500 ? "client error" : "server error";
  return { code, meaning, family };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "tool failed" };
  }
}
