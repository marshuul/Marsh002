import type { OptionsSkillOutput } from "../../../../types/skill";

export interface OptionsAnswerEntry {
  question: string;
  answer: string;
}

/**
 * Structural guard for the "options" skill payload  -  parsed JSON is always
 * `unknown` at the boundary (model output, or a message persisted under an
 * older shape of this skill), so this must be checked before trusting
 * `.questions` exists rather than just checking `.skill === "options"`.
 */
export function isOptionsSkillOutput(data: unknown): data is OptionsSkillOutput {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  return (
    d.skill === "options" &&
    Array.isArray(d.questions) &&
    d.questions.length > 0 &&
    d.questions.every(
      (q) =>
        q &&
        typeof q === "object" &&
        typeof (q as Record<string, unknown>).question === "string" &&
        Array.isArray((q as Record<string, unknown>).options),
    )
  );
}

/**
 * Combines answers to every question in an options gallery into a single
 * plain-text reply, sent as one ordinary user chat message once the last
 * question is answered  -  never one round-trip per question. The format is
 * deterministic (numbered "question\nanswer" blocks separated by a blank
 * line) so `parseCombinedAnswer` below can split it back apart reliably for
 * the history recap, while still reading naturally in the transcript.
 */
export function buildCombinedAnswer(entries: OptionsAnswerEntry[]): string {
  return entries.map((e, i) => `${i + 1}. ${e.question}\n${e.answer}`).join("\n\n");
}

/**
 * Inverse of `buildCombinedAnswer`. Returns the per-question answers in
 * order, or null if `text` doesn't look like it was built by us (e.g. the
 * user edited the message, or `count` doesn't match)  -  callers should
 * degrade gracefully (no per-question highlight) rather than guess.
 */
export function parseCombinedAnswer(text: string, count: number): string[] | null {
  const blocks = text.split(/\n\n(?=\d+\.\s)/);
  if (blocks.length !== count) return null;
  const answers: string[] = [];
  for (const block of blocks) {
    const newlineIndex = block.indexOf("\n");
    if (newlineIndex === -1) return null;
    answers.push(block.slice(newlineIndex + 1).trim());
  }
  return answers;
}
