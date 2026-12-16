import type { ActionReceipt, AgentResponsePart, ResponseArtifact } from "@marsh002/core";
import { summarizeActionReceipts } from "@marsh002/core";

export type ResponsePartEvent =
  | { type: "generation_finished" }
  | { type: "continuation_started"; callId: string }
  | { type: "text_delta"; text: string }
  | { type: "tool_preamble"; callId: string; text: string }
  | { type: "tool_started"; callId: string; name: string }
  | {
      type: "tool_finished";
      callId: string;
      name: string;
      status: "complete" | "error";
      receipt?: ActionReceipt;
    }
  | { type: "artifact"; artifact: ResponseArtifact; callId?: string };

/** Immutable ordering: a text delta after a tool always starts a new Markdown block. */
export function reduceResponseParts(
  parts: AgentResponsePart[],
  event: ResponsePartEvent,
): AgentResponsePart[] {
  if (event.type === "generation_finished")
    return parts.map((part) => {
      if (part.type !== "tool") return part;
      const { awaitingResponse: _awaiting, ...finished } = part;
      return finished;
    });
  if (event.type === "continuation_started")
    return parts.map((part) =>
      part.type === "tool" && part.id === event.callId ? { ...part, awaitingResponse: true } : part,
    );
  if (event.type === "tool_preamble") {
    if (!event.text.trim() || parts.some((part) => part.id === `intro-${event.callId}`))
      return parts;
    const index = parts.findIndex((part) => part.id === event.callId);
    const before = index < 0 ? parts : parts.slice(0, index);
    const after = index < 0 ? [] : parts.slice(index);
    return [...before, { id: `intro-${event.callId}`, type: "text", text: event.text }, ...after];
  }
  if (event.type === "text_delta") {
    const last = parts.at(-1);
    return last?.type === "text"
      ? [...parts.slice(0, -1), { ...last, text: last.text + event.text }]
      : [...parts, { id: `text-${parts.length}`, type: "text", text: event.text }];
  }
  if (event.type === "tool_started") {
    return parts.some((part) => part.id === event.callId)
      ? parts
      : [...parts, { id: event.callId, type: "tool", name: event.name, status: "running" }];
  }
  if (event.type === "tool_finished") {
    return parts.map((part) =>
      part.id === event.callId && part.type === "tool"
        ? { ...part, status: event.status, ...(event.receipt ? { receipt: event.receipt } : {}) }
        : part,
    );
  }
  const target =
    event.callId ?? [...parts].reverse().find((part) => part.type === "tool" && !part.artifact)?.id;
  if (target && parts.some((part) => part.id === target)) {
    return parts.map((part) =>
      part.id === target && part.type === "tool"
        ? { ...part, artifact: event.artifact, status: "complete" }
        : part,
    );
  }
  return [
    ...parts,
    {
      id: event.artifact.id,
      type: "tool",
      name: event.artifact.skillId,
      artifact: event.artifact,
      status: "complete",
    },
  ];
}

export function finishResponseParts(parts: AgentResponsePart[]): AgentResponsePart[] {
  return parts.map((part) => {
    if (part.type !== "tool") return part;
    const { awaitingResponse: _awaiting, ...finished } = part;
    return part.status === "running" ? { ...finished, status: "error" } : finished;
  });
}

/** Minimal history recap gives the model continuity without resending card bodies or answer keys. */
export function summarizeResponseTools(parts: AgentResponsePart[] | undefined): string {
  return (parts ?? [])
    .flatMap((part) => {
      if (part.type !== "tool") return [];
      const data = part.artifact?.data;
      if (part.receipt) return [summarizeActionReceipts([part.receipt])];
      if (!data) return [`[${part.name}: ${part.status}]`];
      const label = typeof data.topic === "string" ? `: ${data.topic}` : "";
      if (data.skill === "options")
        return [`[Questions: ${JSON.stringify(data.questions).slice(0, 1400)}]`];
      return [
        `[${part.artifact?.skillId ?? part.name} artifact ID ${part.artifact?.id ?? part.id}${label}: ${part.status}]`,
      ];
    })
    .join("\n");
}
