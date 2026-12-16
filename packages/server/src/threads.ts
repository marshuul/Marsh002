import type { ProviderMessage } from "@marsh002/core";

export interface ThreadMessage {
  id: string;
  parentId: string | null;
  role: "user" | "assistant";
  content: string;
}

/** Walks parent links from `leafId` to the root and returns the messages oldest first. */
export function buildThread(all: ThreadMessage[], leafId: string | null): ThreadMessage[] {
  const byId = new Map(all.map((m) => [m.id, m]));
  const chain: ThreadMessage[] = [];
  const seen = new Set<string>();
  let current = leafId ? byId.get(leafId) : undefined;
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    chain.push(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return chain.reverse();
}

export function toProviderMessages(
  systemPrompt: string,
  thread: ThreadMessage[],
): ProviderMessage[] {
  const system: ProviderMessage[] = systemPrompt.trim()
    ? [{ role: "system", content: systemPrompt }]
    : [];
  return [...system, ...thread.map((m) => ({ role: m.role, content: m.content }))];
}

export function titleFromMessage(content: string): string {
  const oneLine = content.replace(/\s+/g, " ").trim();
  return oneLine.length > 60 ? `${oneLine.slice(0, 57)}...` : oneLine || "New chat";
}
