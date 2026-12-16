/**
 * Client-side relevance scoring + formatting for the memory bank: the client
 * already holds the data (see services/memories.ts's subscribeMemoriesDoc),
 * scores it locally against the outgoing message, and sends up only a compact
 * formatted string. The server (api/chat.ts) just relays whatever it receives
 * into the system prompt, so scoring on every message costs no extra request.
 */

import type { StoredMemory } from "../services/memories";
import { scoreKeywordOverlap } from "./keywordScore";

const MEMORY_INJECT_TOP_N = 4;
const MEMORY_INJECT_FALLBACK_N = 10;

/** Broad "tell me everything" asks score zero against any specific memory's keywords by construction — this narrow check is what still lets that phrasing work, without needing a server round-trip to detect it. */
const FULL_DUMP_PATTERNS: RegExp[] = [
  /\bwhat do you (remember|know) about me\b/i,
  /\bdo you (remember|know) (me|anything about me)\b/i,
  /\bqu'est[- ]ce que tu (sais|te souviens) (sur|de) moi\b/i,
  /ماذا تعرف عني/,
  /هل تتذكر عني/,
];

function wantsFullDump(message: string): boolean {
  return FULL_DUMP_PATTERNS.some((p) => p.test(message));
}

/**
 * Ranks stored memories against the outgoing message by keyword overlap,
 * same logic previously run server-side (see git history of api/chat.ts's
 * rankMemories) — top N by score, or the most recent N when nothing scores
 * but the message is a broad recall ask, or [] otherwise (most ordinary
 * messages have nothing to do with any stored memory).
 */
function rankMemories(all: StoredMemory[], message: string): StoredMemory[] {
  if (all.length === 0) return [];
  const scored = all
    .map((m) => ({ m, score: scoreKeywordOverlap(m.keywords, message) }))
    .sort((a, b) => b.score - a.score);
  if (scored[0].score > 0) {
    return scored.slice(0, MEMORY_INJECT_TOP_N).map((s) => s.m);
  }
  if (!wantsFullDump(message)) return [];
  return [...all].sort((a, b) => b.createdAt - a.createdAt).slice(0, MEMORY_INJECT_FALLBACK_N);
}

/** Same bracket-header format the server's MEMORY_CONTEXT_SKILL.build() used to produce, kept identical so the prompt shape the assistant sees is unchanged. */
function formatMemoryBlock(memories: StoredMemory[]): string {
  return `[Things you remember about the user]\n${memories.map((m) => `- ${m.text}`).join("\n")}`;
}

/** Returns undefined when nothing's relevant — callers should simply omit the field rather than send an empty string. */
export function computeMemoryContext(
  memories: StoredMemory[],
  message: string,
): string | undefined {
  const ranked = rankMemories(memories, message);
  return ranked.length > 0 ? formatMemoryBlock(ranked) : undefined;
}
