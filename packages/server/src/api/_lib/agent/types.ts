import type { ActionReceipt, ProviderId, ResponseDebugMeta, ThinkingLevel } from "@marsh002/core";
import type { ChatMessage } from "../types.js";

export type { ProviderId } from "@marsh002/core";
export type RequestStatus =
  "received" | "reserved" | "running" | "settled" | "released" | "uncertain";

/** One USD is exactly 1,000,000,000,000 cost units. */
export type CostUnits = number;

export interface NormalizedUsage {
  inputTokens: number;
  cachedInputTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  imageInputTokens: number;
  toolCalls: number;
  providerReportedCostUnits?: CostUnits;
}

export interface PricingVersion {
  id: string;
  provider: ProviderId;
  model: string;
  /** False when nobody entered a price for this model, so its cost counts as zero. */
  known: boolean;
  inputUnitsPerMillionTokens: CostUnits;
  cachedInputUnitsPerMillionTokens: CostUnits;
  cacheWriteUnitsPerMillionTokens: CostUnits;
  outputUnitsPerMillionTokens: CostUnits;
  webSearchUnitsPerCall: CostUnits;
  imageSafetyUnitsPerImage: CostUnits;
}

export interface CostEstimateInput {
  conservativeInputTokens: number;
  maximumOutputTokens: number;
  imageCount: number;
  maximumWebSearchCalls: number;
}

export interface ProviderRequest {
  messages: ChatMessage[];
  systemInstruction: string;
  maximumOutputTokens: number;
  webSearch: boolean;
  includeConversationTitle: boolean;
  /** Left out when the model decides by itself. */
  thinking?: Exclude<ThinkingLevel, "auto">;
  tools?: AgentToolDefinition[];
  /** Read server-owned tool activation after a skill load, before each round. */
  getToolConfiguration?: () => AgentToolConfiguration;
  toolChoice?: "auto" | "required" | { type: "web_search" };
  executeTool?: AgentToolExecutor;
  maximumToolRounds?: number;
  maximumToolCalls?: number;
  cacheKey?: string;
  /** Persist a dispatch fence before each provider call. Failure prevents spending. */
  onProviderDispatch?: () => Promise<void>;
  /** Cumulative confirmed usage, persisted before tools or another provider round. */
  onUsageCheckpoint?: (usage: NormalizedUsage) => Promise<void>;
}

export interface AgentToolDefinition {
  type: "function";
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  strict: true;
}

export interface AgentToolConfiguration {
  tools: AgentToolDefinition[];
  additionalInstruction: string;
}

export interface AgentToolCall {
  callId: string;
  name: string;
  argumentsJson: string;
  /** Provider data that must be returned unchanged with this call. */
  extraContent?: unknown;
}

/** Presentation metadata for tools that create an artifact, never stored inside its data. */
export interface AgentArtifactToolPresentation {
  conversationTitle?: string;
  message: string | null;
  afterMessage: string | null;
  continueResponse: boolean;
}

export interface AgentArtifact {
  id: string;
  skillId: string;
  data: Record<string, unknown>;
}

export interface AgentToolResult {
  receipt?: ActionReceipt;
  modelOutput: Record<string, unknown>;
  artifacts?: AgentArtifact[];
}

export type AgentToolExecutor = (call: AgentToolCall) => Promise<AgentToolResult>;

export type NormalizedStreamEvent =
  | { type: "continuation_started"; callId: string }
  | { type: "heartbeat" }
  | { type: "text_delta"; text: string }
  | { type: "title"; title: string }
  | { type: "search_started" }
  | { type: "tool_preamble"; callId: string; text: string }
  | { type: "tool_started"; callId: string; name: string }
  | {
      type: "tool_finished";
      callId: string;
      name: string;
      status: "complete" | "error";
      receipt?: ActionReceipt;
    }
  | { type: "artifact"; artifact: AgentArtifact; callId?: string }
  | { type: "citation"; url: string; title?: string; startIndex?: number; endIndex?: number }
  | { type: "usage"; usage: NormalizedUsage };

export interface ProviderExecution {
  events: AsyncIterable<NormalizedStreamEvent>;
  providerRequestId?: string;
}

export interface ProviderAdapter {
  readonly provider: ProviderId;
  estimateMaximumCost(input: CostEstimateInput, pricing: PricingVersion): CostUnits;
  sendRequest(request: ProviderRequest, signal: AbortSignal): Promise<ProviderExecution>;
  calculateActualCost(usage: NormalizedUsage, pricing: PricingVersion): CostUnits;
}

export interface CapabilityPolicy {
  persistentMemory: boolean;
  webSearch: boolean;
  attachments: boolean;
}

export interface RequestLimits {
  maximumMessages: number;
  maximumMessageCharacters: number;
  maximumMessageBytes: number;
  maximumCombinedCharacters: number;
  maximumCombinedBytes: number;
  maximumConservativeInputTokens: number;
  maximumOutputTokens: number;
  maximumImagesPerRequest: number;
  maximumFilesPerRequest: number;
}

export interface RateLimitPolicy {
  requestsPerMinute: number;
  requestsPerHour: number;
  maximumRunningRequests: number;
}

export interface AccountPolicy {
  provider: ProviderId;
  providerModel: string;
  /** Spending limit per month in cost units, or null when there is none. */
  allowanceUnits: CostUnits | null;
  capabilities: CapabilityPolicy;
  requestLimits: RequestLimits;
  rateLimits: RateLimitPolicy;
}

export interface UsageSummary {
  usedBasisPoints: number;
  remainingBasisPoints: number;
  resetsAt: number;
  exhausted: boolean;
  spentUsd: number;
  limitUsd: number | null;
}

export interface AgentStreamStartEvent {
  type: "start";
  requestId: string;
}

export type AgentStreamEvent =
  | { type: "generation_finished" }
  | { type: "continuation_started"; callId: string }
  | { type: "response_meta"; meta: ResponseDebugMeta }
  | AgentStreamStartEvent
  | { type: "heartbeat" }
  | { type: "text_delta"; text: string }
  | { type: "title"; title: string }
  | { type: "search_started" }
  | { type: "tool_preamble"; callId: string; text: string }
  | { type: "tool_started"; callId: string; name: string }
  | {
      type: "tool_finished";
      callId: string;
      name: string;
      status: "complete" | "error";
      receipt?: ActionReceipt;
    }
  | { type: "artifact"; artifact: AgentArtifact; callId?: string }
  | { type: "citation"; url: string; title?: string; startIndex?: number; endIndex?: number }
  | { type: "done" }
  | { type: "error"; code: string; retryable: boolean };
