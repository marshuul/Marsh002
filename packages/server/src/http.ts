import type { IncomingMessage, ServerResponse } from "node:http";

/** What endpoint handlers receive: Node's own objects plus a parsed body and query. */
export interface ApiRequest extends IncomingMessage {
  body: unknown;
  query: Record<string, string | undefined>;
}

export interface ApiResponse extends ServerResponse {
  status(code: number): ApiResponse;
  json(body: unknown): ApiResponse;
}

export type ApiHandler = (req: ApiRequest, res: ApiResponse) => Promise<void> | void;

/** Runs one handler against the raw request and response, so it can stream and notice disconnects. */
export async function runHandler(
  handler: ApiHandler,
  incoming: IncomingMessage,
  outgoing: ServerResponse,
  body: unknown,
  query: Record<string, string | undefined>,
): Promise<void> {
  const req = Object.assign(incoming, { body, query }) as ApiRequest;
  const res = Object.assign(outgoing, {
    status(code: number) {
      outgoing.statusCode = code;
      return res;
    },
    json(value: unknown) {
      outgoing.setHeader("Content-Type", "application/json; charset=utf-8");
      outgoing.end(JSON.stringify(value));
      return res;
    },
  }) as ApiResponse;
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  try {
    await handler(req, res);
  } catch (error) {
    console.error("[api] handler failed:", error);
    if (res.headersSent) res.end();
    else res.status(500).json({ error: "Server error" });
  }
}
