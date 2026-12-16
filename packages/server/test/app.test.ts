import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ChatStreamEvent } from "@marsh002/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { createDb } from "../src/db/client";
import { SecretStore, SettingsStore } from "../src/storage";

const H = { host: "localhost:4317" };
const JSON_H = { ...H, "content-type": "application/json" };

let dir: string;
let app: ReturnType<typeof createApp>;

function build(accessToken?: string) {
  dir = mkdtempSync(join(tmpdir(), "marsh002-"));
  app = createApp({
    db: createDb(":memory:"),
    settings: new SettingsStore(dir),
    secrets: new SecretStore(dir, {}),
    accessToken,
  });
}

beforeEach(() => build());
afterEach(() => rmSync(dir, { recursive: true, force: true }));

async function createConversation(): Promise<string> {
  const res = await app.request("/api/v1/conversations", {
    method: "POST",
    headers: JSON_H,
    body: "{}",
  });
  expect(res.status).toBe(201);
  return ((await res.json()) as { conversation: { id: string } }).conversation.id;
}

async function readEvents(res: Response): Promise<ChatStreamEvent[]> {
  const text = await res.text();
  return text
    .split("\n")
    .filter((l) => l.startsWith("data:"))
    .map((l) => JSON.parse(l.slice(5)) as ChatStreamEvent);
}

describe("security", () => {
  it("serves health on a local host and sets security headers", async () => {
    const res = await app.request("/api/v1/health", { headers: H });
    expect(res.status).toBe(200);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    const csp = res.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("font-src 'self' data:");
  });

  it("rejects unexpected Host headers (DNS rebinding)", async () => {
    const res = await app.request("/api/v1/health", { headers: { host: "evil.example.com" } });
    expect(res.status).toBe(403);
  });

  it("rejects cross-site writes", async () => {
    const res = await app.request("/api/v1/conversations", {
      method: "POST",
      headers: { ...JSON_H, origin: "https://evil.example.com" },
      body: "{}",
    });
    expect(res.status).toBe(403);
  });

  it("requires the access token when one is configured", async () => {
    build("s3cret-token");
    expect((await app.request("/api/v1/conversations", { headers: H })).status).toBe(401);
    const ok = await app.request("/api/v1/conversations", {
      headers: { ...H, authorization: "Bearer s3cret-token" },
    });
    expect(ok.status).toBe(200);
  });
});

describe("settings", () => {
  it("never returns the API key", async () => {
    await app.request("/api/v1/settings/api-key", {
      method: "PUT",
      headers: JSON_H,
      body: JSON.stringify({ apiKey: "sk-test-123" }),
    });
    const res = await app.request("/api/v1/settings", { headers: H });
    const text = await res.text();
    expect(text).not.toContain("sk-test-123");
    expect(JSON.parse(text).apiKeyConfigured).toBe(true);
  });

  it("validates settings", async () => {
    const res = await app.request("/api/v1/settings", {
      method: "PUT",
      headers: JSON_H,
      body: JSON.stringify({ theme: { accent: "nope" } }),
    });
    expect(res.status).toBe(400);
  });
});

describe("conversations and chat", () => {
  it("creates, renames, lists and deletes conversations", async () => {
    const id = await createConversation();
    const patch = await app.request(`/api/v1/conversations/${id}`, {
      method: "PATCH",
      headers: JSON_H,
      body: JSON.stringify({ title: "Renamed" }),
    });
    expect(patch.status).toBe(200);
    const list = (await (await app.request("/api/v1/conversations", { headers: H })).json()) as {
      conversations: { title: string }[];
    };
    expect(list.conversations[0]?.title).toBe("Renamed");
    expect(
      (await app.request(`/api/v1/conversations/${id}`, { method: "DELETE", headers: H })).status,
    ).toBe(200);
    expect((await app.request(`/api/v1/conversations/${id}`, { headers: H })).status).toBe(404);
  });

  it("streams a reply with the echo provider and stores usage", async () => {
    const id = await createConversation();
    const res = await app.request(`/api/v1/conversations/${id}/messages`, {
      method: "POST",
      headers: JSON_H,
      body: JSON.stringify({ content: "hello world" }),
    });
    const events = await readEvents(res);
    const text = events.flatMap((e) => (e.type === "text" ? [e.delta] : [])).join("");
    expect(text).toBe("You said: hello world");
    const done = events.find((e) => e.type === "done");
    expect(done?.type === "done" && done.message.outputTokens).toBeGreaterThan(0);

    const thread = (await (
      await app.request(`/api/v1/conversations/${id}`, { headers: H })
    ).json()) as {
      conversation: { title: string };
      messages: { role: string; parentId: string | null }[];
    };
    expect(thread.conversation.title).toBe("hello world");
    expect(thread.messages.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(thread.messages[1]?.parentId).not.toBeNull();

    const usage = (await (await app.request("/api/v1/usage", { headers: H })).json()) as {
      allTime: { outputTokens: number };
      month: { outputTokens: number };
    };
    expect(usage.allTime.outputTokens).toBeGreaterThan(0);
    expect(usage.month.outputTokens).toBeGreaterThan(0);
  });

  it("reports a missing API key without leaking details", async () => {
    await app.request("/api/v1/settings", {
      method: "PUT",
      headers: JSON_H,
      body: JSON.stringify({ provider: { kind: "anthropic", model: "x" } }),
    });
    const id = await createConversation();
    const res = await app.request(`/api/v1/conversations/${id}/messages`, {
      method: "POST",
      headers: JSON_H,
      body: JSON.stringify({ content: "hi" }),
    });
    const events = await readEvents(res);
    const err = events.find((e) => e.type === "error");
    expect(err?.type === "error" && err.message).toContain("API key");
  });

  it("enforces the rate limit", async () => {
    await app.request("/api/v1/settings", {
      method: "PUT",
      headers: JSON_H,
      body: JSON.stringify({ limits: { requestsPerMinute: 1 } }),
    });
    const id = await createConversation();
    const send = () =>
      app.request(`/api/v1/conversations/${id}/messages`, {
        method: "POST",
        headers: JSON_H,
        body: JSON.stringify({ content: "x" }),
      });
    expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(429);
  });
});

describe("branching", () => {
  type Thread = {
    conversation: { activeLeafId: string | null };
    messages: { id: string; role: string; parentId: string | null; content: string }[];
  };
  const getThread = async (id: string) =>
    (await (await app.request(`/api/v1/conversations/${id}`, { headers: H })).json()) as Thread;
  const post = (path: string, body?: unknown) =>
    app.request(path, {
      method: "POST",
      headers: JSON_H,
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  it("edits a message into a sibling branch and regenerates a reply", async () => {
    const id = await createConversation();
    await (await post(`/api/v1/conversations/${id}/messages`, { content: "first" })).text();
    await (await post(`/api/v1/conversations/${id}/messages`, { content: "second" })).text();
    let thread = await getThread(id);
    const [u1, a1, u2, a2] = thread.messages;
    if (!u1 || !a1 || !u2 || !a2) throw new Error("expected 4 messages");
    expect(thread.conversation.activeLeafId).toBe(a2.id);

    // Edit "second": new user message with the same parent as u2.
    await (
      await post(`/api/v1/conversations/${id}/messages`, {
        content: "second (edited)",
        parentId: u2.parentId,
      })
    ).text();
    thread = await getThread(id);
    expect(thread.messages).toHaveLength(6);
    const edited = thread.messages.find((m) => m.content === "second (edited)");
    expect(edited?.parentId).toBe(a1.id);
    // The provider only saw the edited branch, not the old "second".
    const reply = thread.messages.find((m) => m.parentId === edited?.id);
    expect(reply?.content).toBe("You said: second (edited)");
    expect(thread.conversation.activeLeafId).toBe(reply?.id);

    // Regenerate the first reply: a new sibling under u1.
    await (await post(`/api/v1/conversations/${id}/messages/${a1.id}/regenerate`)).text();
    thread = await getThread(id);
    expect(thread.messages.filter((m) => m.parentId === u1.id)).toHaveLength(2);

    // Switch back to the original branch.
    const patch = await app.request(`/api/v1/conversations/${id}`, {
      method: "PATCH",
      headers: JSON_H,
      body: JSON.stringify({ activeLeafId: a2.id }),
    });
    expect(patch.status).toBe(200);
    expect((await getThread(id)).conversation.activeLeafId).toBe(a2.id);
  });

  it("rejects regenerating a user message and unknown leaves", async () => {
    const id = await createConversation();
    await (await post(`/api/v1/conversations/${id}/messages`, { content: "hi" })).text();
    const [u1] = (await getThread(id)).messages;
    expect((await post(`/api/v1/conversations/${id}/messages/${u1?.id}/regenerate`)).status).toBe(
      400,
    );
    const bad = await app.request(`/api/v1/conversations/${id}`, {
      method: "PATCH",
      headers: JSON_H,
      body: JSON.stringify({ activeLeafId: "nope" }),
    });
    expect(bad.status).toBe(400);
  });
});

describe("search", () => {
  it("finds conversations by title or message content and treats % literally", async () => {
    const a = await createConversation();
    const b = await createConversation();
    await (
      await app.request(`/api/v1/conversations/${a}/messages`, {
        method: "POST",
        headers: JSON_H,
        body: JSON.stringify({ content: "pineapple pizza" }),
      })
    ).text();
    await (
      await app.request(`/api/v1/conversations/${b}/messages`, {
        method: "POST",
        headers: JSON_H,
        body: JSON.stringify({ content: "100% sure" }),
      })
    ).text();
    const search = async (q: string) =>
      (
        (await (
          await app.request(`/api/v1/conversations?q=${encodeURIComponent(q)}`, { headers: H })
        ).json()) as {
          conversations: { id: string }[];
        }
      ).conversations.map((c) => c.id);
    expect(await search("pineapple")).toEqual([a]);
    expect(await search("100%")).toEqual([b]);
    expect(await search("%")).toEqual([b]);
    expect(await search("nothing-here")).toEqual([]);
  });
});

describe("budget and cost", () => {
  it("blocks replies that would exceed the monthly token budget", async () => {
    await app.request("/api/v1/settings", {
      method: "PUT",
      headers: JSON_H,
      body: JSON.stringify({
        limits: { monthlyTokenLimit: 1000 },
        provider: { maxOutputTokens: 4096 },
      }),
    });
    const id = await createConversation();
    const res = await app.request(`/api/v1/conversations/${id}/messages`, {
      method: "POST",
      headers: JSON_H,
      body: JSON.stringify({ content: "hi" }),
    });
    const events = await readEvents(res);
    const err = events.find((e) => e.type === "error");
    expect(err?.type === "error" && err.message).toContain("budget");
    expect(events.some((e) => e.type === "text")).toBe(false);
  });

  it("estimates cost from user-entered prices", async () => {
    await app.request("/api/v1/settings", {
      method: "PUT",
      headers: JSON_H,
      body: JSON.stringify({
        provider: { model: "echo-1" },
        pricing: { "echo-1": { inputPerMTok: 1000, outputPerMTok: 1000 } },
      }),
    });
    const id = await createConversation();
    await (
      await app.request(`/api/v1/conversations/${id}/messages`, {
        method: "POST",
        headers: JSON_H,
        body: JSON.stringify({ content: "hello" }),
      })
    ).text();
    const usage = (await (await app.request("/api/v1/usage", { headers: H })).json()) as {
      month: { costUsd: number | null };
    };
    expect(usage.month.costUsd).toBeGreaterThan(0);
  });
});
