import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defaultSettings, type Settings } from "@marsh002/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type RunningServer, startServer } from "../src/index.js";
import { settingsWith, useDataDir } from "./helpers.js";

/** A 1x1 picture. */
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const directory = useDataDir();
let server: RunningServer;
beforeEach(async () => {
  server = await startServer({ dataDir: directory.path, port: 0 });
});
afterEach(() => server.close());

const json = (method: string, body: unknown, headers: Record<string, string> = {}) => ({
  method,
  headers: { "Content-Type": "application/json", ...headers },
  body: JSON.stringify(body),
});
const save = (settings: Settings) => fetch(`${server.url}/api/settings`, json("PUT", settings));
const chatBody = (content: string, extra: object = {}) => ({
  requestId: randomUUID(),
  conversationId: "conversation",
  language: "en",
  messages: [{ role: "user", content, timestamp: 1 }],
  webSearch: false,
  includeConversationTitle: false,
  ...extra,
});
const chat = (content: string, extra?: object, signal?: AbortSignal) =>
  fetch(`${server.url}/api/chat`, { ...json("POST", chatBody(content, extra)), signal });
const policy = async () =>
  (await (await fetch(`${server.url}/api/chat`)).json()) as { usage: { spentUsd: number } };
async function events(response: Response): Promise<{ type: string; [key: string]: unknown }[]> {
  return (await response.text())
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as { type: string });
}

describe("chat", () => {
  it("streams a reply without any API key and counts it as free", async () => {
    const response = await chat("hello there");
    expect(response.status).toBe(200);
    const received = await events(response);
    expect(received[0]?.type).toBe("start");
    expect(received.at(-1)?.type).toBe("done");
    const text = received.filter((event) => event.type === "text_delta").map((event) => event.text);
    expect(text.join("")).toContain("hello there");
    expect((await policy()).usage.spentUsd).toBe(0);
  });

  it("explains a provider that has no key instead of calling it", async () => {
    const response = await chat("hi", { providerOverride: "anthropic" });
    expect(await response.json()).toMatchObject({ code: "provider_not_configured" });
  });

  it("enforces the message limit with a retry time", async () => {
    await save(settingsWith({ limits: { requestsPerMinute: 1 } }));
    await (await chat("one")).text();
    const limited = await chat("two");
    expect(limited.status).toBe(429);
    expect(await limited.json()).toMatchObject({ code: "rate_limit" });
  });
});

describe("an OpenAI-compatible server", () => {
  let provider: Server;
  let finish = true;
  let seesPictures = true;
  let received: { headers: Record<string, unknown>; body: string }[] = [];
  beforeEach(async () => {
    finish = true;
    seesPictures = true;
    received = [];
    provider = createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
      });
      req.on("end", () => {
        if (req.url?.endsWith("/models")) {
          res.end(
            JSON.stringify({
              data: [
                { id: "models/chat-10", display_name: "Chat 10" },
                { id: "chat-2" },
                { id: "text-embedding-3" },
                { id: "chat-2-tts" },
                { id: 5 },
              ],
            }),
          );
          return;
        }
        received.push({ headers: req.headers, body });
        if (!seesPictures && body.includes("image_url")) {
          res.writeHead(400).end("this model does not support image input");
          return;
        }
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: "Hi there" } }] })}\n\n`);
        if (!finish) return;
        res.write(
          `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 1_000, completion_tokens: 100 } })}\n\n`,
        );
        res.end("data: [DONE]\n\n");
      });
    });
    await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
    const { port } = provider.address() as AddressInfo;
    await save(
      settingsWith({
        providers: {
          default: "compatible",
          models: { ...defaultSettings.providers.models, compatible: "local-model" },
          compatibleBaseUrl: `http://127.0.0.1:${port}/v1`,
        },
        limits: { monthlyBudgetUsd: 100 },
        pricing: { "local-model": { inputPerMTok: 10, outputPerMTok: 100 } },
      }),
    );
  });
  afterEach(async () => {
    provider.closeAllConnections();
    await new Promise((resolve) => provider.close(resolve));
  });

  it("lists the models that can chat, in a readable order", async () => {
    const list = await fetch(`${server.url}/api/models?provider=compatible`);
    expect(await list.json()).toEqual({
      models: [{ id: "chat-2" }, { id: "chat-10", name: "Chat 10" }],
    });
    const models = (provider: string) => fetch(`${server.url}/api/models?provider=${provider}`);
    expect(await (await models("openai")).json()).toEqual({ code: "provider_not_configured" });
    expect((await models("https://evil.example")).status).toBe(400);
  });

  it("sends the thinking level, and says how long the reply took", async () => {
    await (await chat("hello")).text();
    expect(received[0]?.body).not.toContain("reasoning_effort");
    const { settings } = (await (await fetch(`${server.url}/api/settings`)).json()) as {
      settings: Settings;
    };
    await save({ ...settings, thinking: "low" });
    const reply = await events(await chat("hello"));
    expect(JSON.parse(received[1]?.body ?? "{}")).toMatchObject({ reasoning_effort: "low" });
    const { meta } = reply.find((event) => event.type === "response_meta") as unknown as {
      meta: { firstTokenMs: number; totalMs: number };
    };
    expect(meta.firstTokenMs).toBeGreaterThanOrEqual(0);
    expect(meta.totalMs).toBeGreaterThanOrEqual(meta.firstTokenMs);
  });

  it("charges exactly the usage it reports", async () => {
    const received = await events(await chat("hello"));
    expect(received.find((event) => event.type === "text_delta")?.text).toBe("Hi there");
    expect((await policy()).usage.spentUsd).toBeCloseTo(0.02);
  });

  it("books a small estimate when the person presses Stop, and logs no error", async () => {
    finish = false;
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const stop = new AbortController();
    const response = await chat("hello", {}, stop.signal);
    await response.body?.getReader().read();
    stop.abort();
    await vi.waitFor(async () => expect((await policy()).usage.spentUsd).toBeGreaterThan(0));
    // The reservation for this request is several dollars; the estimate is cents.
    expect((await policy()).usage.spentUsd).toBeLessThan(0.1);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  const withPicture = [
    {
      role: "user",
      content: "What is this?",
      timestamp: 1,
      images: [{ id: "a", name: "dot.png", mimeType: "image/png", data: PNG }],
    },
    { role: "assistant", content: "A dot.", timestamp: 2 },
    { role: "user", content: "What color?", timestamp: 3 },
  ];

  it("still shows the model a picture from an earlier message", async () => {
    await events(await chat("", { messages: withPicture }));
    expect(received).toHaveLength(1);
    expect(received[0]?.body).toContain(PNG);
  });

  it("answers without the picture when the model cannot see", async () => {
    seesPictures = false;
    const reply = await events(await chat("", { messages: withPicture }));
    expect(reply.at(-1)?.type).toBe("done");
    expect(received).toHaveLength(2);
    expect(received[1]?.body).toContain("What is this?");
    expect(received[1]?.body).toContain("cannot see pictures");
  });

  it("stops before the request when the limit cannot cover it", async () => {
    const settings = (await (await fetch(`${server.url}/api/settings`)).json()) as {
      settings: Settings;
    };
    await save({
      ...settings.settings,
      limits: { ...settings.settings.limits, monthlyBudgetUsd: 0.01 },
    });
    const response = await chat("hello");
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "quota_exhausted" });
    expect(received).toHaveLength(0);
  });
});

describe("settings and keys", () => {
  it("stores a key privately and never returns it", async () => {
    const key = "sk-test-0123456789";
    const response = await fetch(
      `${server.url}/api/settings/key`,
      json("PUT", { provider: "anthropic", apiKey: key }),
    );
    const body = await response.text();
    expect(JSON.parse(body)).toMatchObject({ keys: { anthropic: "file", openai: null } });
    expect(body).not.toContain(key);
    expect(
      readFileSync(join(directory.path, "settings.json"), { flag: "a+" }).toString(),
    ).not.toContain(key);
    if (process.platform !== "win32")
      expect(statSync(join(directory.path, "secrets.json")).mode & 0o777).toBe(0o600);
  });

  it("only accepts a logo that really is a small square picture", async () => {
    const withLogo = (logo: string) => ({
      ...defaultSettings,
      assistant: { ...defaultSettings.assistant, logo },
    });
    const png = (width: number, height: number) => {
      // Only the header is read, so the picture needs no pixels.
      const header = Buffer.alloc(33);
      header.write("\x89PNG\r\n\x1a\n", 0, "latin1");
      header.writeUInt32BE(13, 8);
      header.write("IHDR", 12, "latin1");
      header.writeUInt32BE(width, 16);
      header.writeUInt32BE(height, 20);
      return `data:image/png;base64,${header.toString("base64")}`;
    };
    const svg = `data:image/svg+xml;base64,${Buffer.from("<svg/>").toString("base64")}`;
    const script = `data:image/png;base64,${Buffer.from("<script>alert(1)</script>").toString("base64")}`;
    expect((await save(withLogo(png(256, 256)))).status).toBe(200);
    for (const bad of [png(256, 200), png(4_000, 4_000), svg, script, "https://example.com/a.png"])
      expect((await save(withLogo(bad))).status, bad.slice(0, 40)).toBe(400);
  });

  it("rejects invalid settings and keeps the old ones", async () => {
    const bad = await fetch(
      `${server.url}/api/settings`,
      json("PUT", { limits: { requestsPerMinute: -1 } }),
    );
    expect(bad.status).toBe(400);
    const current = await (await fetch(`${server.url}/api/settings`)).json();
    expect(current).toMatchObject({ settings: { limits: { requestsPerMinute: 60 } } });
  });
});

describe("conversations", () => {
  it("saves a chat, returns it, and forgets its messages when deleted", async () => {
    const conversation = {
      action: "save",
      conversationId: "chat-1",
      title: "First chat",
      messages: [{ id: "m1", role: "user", content: "a private sentence", timestamp: 1 }],
    };
    const post = (body: object) => fetch(`${server.url}/api/conversations`, json("POST", body));
    expect((await post(conversation)).status).toBe(200);
    const read = async () => (await fetch(`${server.url}/api/conversations`)).text();
    expect(await read()).toContain("a private sentence");
    const removed = await post({ action: "meta", conversationId: "chat-1", deleted: true });
    expect(removed.status).toBe(200);
    expect(await read()).not.toContain("a private sentence");
  });
});

describe("images", () => {
  const image = { id: "picture-1", name: "dot.png", mimeType: "image/png", data: PNG };
  const post = (body: object) => fetch(`${server.url}/api/images`, json("POST", body));
  const read = (id: string) => fetch(`${server.url}/api/images?id=${id}`);

  it("keeps a picture across restarts and deletes it with its chat", async () => {
    expect((await post({ conversationId: "chat-1", image })).status).toBe(200);
    expect(
      (await post({ conversationId: "chat-2", image: { ...image, id: "other" } })).status,
    ).toBe(200);
    await server.close();
    server = await startServer({ dataDir: directory.path, port: 0 });
    const saved = await read("picture-1");
    expect(saved.headers.get("content-type")).toBe("image/png");
    expect(Buffer.from(await saved.arrayBuffer()).toString("base64")).toBe(PNG);
    await fetch(
      `${server.url}/api/conversations`,
      json("POST", { action: "meta", conversationId: "chat-1", deleted: true }),
    );
    expect((await read("picture-1")).status).toBe(404);
    expect((await read("other")).status).toBe(200);
  });

  it("rejects anything that is not really a picture", async () => {
    const script = Buffer.from("<script>alert(1)</script>").toString("base64");
    for (const bad of [
      { ...image, data: script },
      { ...image, mimeType: "image/svg+xml" },
      { ...image, id: "../x" },
    ])
      expect((await post({ conversationId: "chat-1", image: bad })).status).toBeGreaterThanOrEqual(
        400,
      );
  });
});

describe("the web app", () => {
  it("is served from any working directory, without leaving its folder", async () => {
    const webRoot = join(directory.path, "web");
    mkdirSync(webRoot);
    writeFileSync(join(webRoot, "index.html"), "<title>app</title>");
    writeFileSync(join(webRoot, "app.js"), "ready");
    writeFileSync(join(directory.path, "private.txt"), "private");
    await server.close();
    const before = process.cwd();
    process.chdir(tmpdir());
    try {
      server = await startServer({ dataDir: directory.path, port: 0, webRoot });
      const read = async (path: string) => (await fetch(`${server.url}${path}`)).text();
      expect(await read("/")).toContain("app");
      expect(await read("/app.js")).toBe("ready");
      expect(await read("/settings/usage")).toContain("<title>app</title>");
      expect(await read("/..%2fprivate.txt")).not.toContain("private");
      expect(await read("/%2e%2e/private.txt")).not.toContain("private");
    } finally {
      process.chdir(before);
    }
  });

  it("reports a port that is already taken", async () => {
    await expect(startServer({ dataDir: directory.path, port: server.port })).rejects.toMatchObject(
      { code: "EADDRINUSE" },
    );
  });
});

describe("request guards", () => {
  it("rejects other hosts, other sites and bodies that are not JSON", async () => {
    const settings = `${server.url}/api/settings`;
    const foreign = await fetch(settings, json("PUT", {}, { Origin: "https://example.com" }));
    expect(foreign.status).toBe(403);
    const plain = await fetch(settings, {
      method: "PUT",
      headers: { "Content-Type": "text/plain" },
      body: "{}",
    });
    expect(plain.status).toBe(415);
    const { request } = await import("node:http");
    const status = await new Promise<number | undefined>((resolve, reject) => {
      request(settings, { headers: { Host: "example.com" } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      })
        .on("error", reject)
        .end();
    });
    expect(status).toBe(403);
  });

  it("requires the access token when one is set", async () => {
    await server.close();
    server = await startServer({ dataDir: directory.path, port: 0, accessToken: "token" });
    expect((await fetch(`${server.url}/api/settings`)).status).toBe(401);
    const allowed = await fetch(`${server.url}/api/settings`, {
      headers: { Authorization: "Bearer token" },
    });
    expect(allowed.status).toBe(200);
  });
});
