import type { ProviderId } from "./providers";

/** What the user picked: the server's default, or one provider explicitly. */
export type ModelChoice = "default" | ProviderId;

/** What one slice of the request was, and how large. */
export interface ResponseContextBlock {
  id: string;
  label: string;
  chars: number;
}

/** Exact usage of one reply, shown in "Response Details". */
export interface ResponseDebugMeta {
  model: string;
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  /** Output tokens spent on thinking, where the provider reports them. */
  reasoningTokens?: number;
  /** Milliseconds until something appeared, and until the reply was complete. */
  firstTokenMs?: number;
  totalMs?: number;
  historyMessages: number;
  historyChars: number;
  historyImages: number;
  contextBlocks: ResponseContextBlock[];
}

/** Facts reported by an executor, separate from the assistant's narration. */
export type ActionStatus = "succeeded" | "failed";
export type ActionData = Record<string, string | number | boolean | null>;
export interface ActionReceipt {
  actionId: string;
  sourceRequestId: string;
  callId?: string;
  kind: string;
  verb: string;
  status: ActionStatus;
  updatedAt: number;
  summary: string;
  reason?: string;
  data?: ActionData;
}

/** Ordered, persisted content for one assistant response. Prose is never stored inside tool cards. */
export interface ResponseArtifact {
  id: string;
  skillId: string;
  data: Record<string, unknown>;
}
export type AgentResponsePart =
  | { id: string; type: "text"; text: string }
  | {
      id: string;
      type: "tool";
      name: string;
      status: "running" | "complete" | "error";
      awaitingResponse?: boolean;
      receipt?: ActionReceipt;
      artifact?: ResponseArtifact;
    };
