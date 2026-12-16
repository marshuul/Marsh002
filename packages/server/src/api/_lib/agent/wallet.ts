import { randomUUID } from "node:crypto";
import { arrayUnion } from "../../../documentStore.js";
import { getDocumentStore } from "../../../runtime.js";
import { monthlyPeriod } from "./periods.js";
import { COST_UNITS_PER_USD, calculateTokenCost } from "./pricing.js";
import { AGENT_REQUEST_LEASE_MS } from "./timing.js";
import type {
  AccountPolicy,
  CostUnits,
  NormalizedUsage,
  PricingVersion,
  RequestStatus,
  UsageSummary,
} from "./types.js";

interface WalletDocument {
  anchor_at?: number;
  period_id: string;
  period_starts_at: number;
  period_ends_at: number;
  allowance_units: number;
  settled_units: number;
  reserved_units: number;
  updated_at: number;
}

interface LedgerDocument {
  request_hash: string;
  status: RequestStatus;
  reserved_cost_units: number;
  wallet_period_id: string;
  wallet_period_starts_at: number;
  status_history?: Array<{ status: RequestStatus; at: number }>;
  attempt_count?: number;
  attempt_token?: string;
  updated_at?: number;
  recovery_after?: number;
  provider_in_flight?: boolean;
  pending_usage?: NormalizedUsage;
  pending_cost_units?: number;
  accounted_cost_units?: number;
  cost_basis?: "provider" | "estimate" | "reservation";
  reconciliation_required?: boolean;
}

export type ReserveResult =
  | { allowed: true; reservedCostUnits: CostUnits; periodEndsAt: number; attemptToken: string }
  | {
      allowed: false;
      reason: "duplicate_request" | "idempotency_conflict" | "allowance_exhausted";
      existingStatus?: RequestStatus;
      resetAt?: number;
    };

/** Spend is tracked per month, counted from the first request. A new limit applies to the running month. */
function walletFor(
  current: Partial<WalletDocument>,
  policy: AccountPolicy,
  now: number,
): WalletDocument {
  const anchorAt = current.anchor_at ?? now;
  const period = monthlyPeriod(anchorAt, now);
  const allowance = policy.allowanceUnits ?? 0;
  if (current.period_id === period.id)
    return { ...(current as WalletDocument), allowance_units: allowance };
  return {
    anchor_at: anchorAt,
    period_id: period.id,
    period_starts_at: period.startsAt,
    period_ends_at: period.endsAt,
    allowance_units: allowance,
    settled_units: 0,
    reserved_units: 0,
    updated_at: now,
  };
}

export async function reserveAgentRequest(params: {
  uid: string;
  requestId: string;
  requestHash: string;
  policy: AccountPolicy;
  pricing: PricingVersion;
  maximumCostUnits: CostUnits;
}): Promise<ReserveResult> {
  const db = getDocumentStore();
  const walletRef = db.doc(`users/${params.uid}/agentWallets/current`);
  const ledgerRef = db.doc(`users/${params.uid}/agentRequests/${params.requestId}`);

  return db.runTransaction(async (transaction) => {
    const [walletSnapshot, ledgerSnapshot] = await Promise.all([
      transaction.get(walletRef),
      transaction.get(ledgerRef),
    ]);
    let releasedRetry: LedgerDocument | undefined;
    if (ledgerSnapshot.exists) {
      const existing = ledgerSnapshot.data() as unknown as LedgerDocument;
      if (existing.request_hash !== params.requestHash) {
        return { allowed: false, reason: "idempotency_conflict" };
      }
      if (existing.status !== "released") {
        return {
          allowed: false,
          reason: "duplicate_request",
          existingStatus: existing.status,
        };
      }
      // A released attempt is certain not to have reached billable provider
      // execution. Reusing the same idempotency key is therefore safe.
      releasedRetry = existing;
    }

    const now = Date.now();
    const previousWallet = (walletSnapshot.data() ?? {}) as Partial<WalletDocument>;
    const wallet = walletFor(previousWallet, params.policy, now);

    const available = Math.max(
      0,
      wallet.allowance_units - wallet.settled_units - wallet.reserved_units,
    );
    if (params.policy.allowanceUnits !== null && params.maximumCostUnits > available) {
      return { allowed: false, reason: "allowance_exhausted", resetAt: wallet.period_ends_at };
    }

    const nextWallet: WalletDocument = {
      ...wallet,
      reserved_units: wallet.reserved_units + params.maximumCostUnits,
      updated_at: now,
    };
    if (
      typeof previousWallet.period_id === "string" &&
      previousWallet.period_id !== wallet.period_id
    ) {
      transaction.set(
        db.doc(`users/${params.uid}/agentWalletPeriods/${previousWallet.period_starts_at}`),
        previousWallet,
      );
    }
    transaction.set(walletRef, { ...nextWallet });
    const ledgerDocument = {
      request_hash: params.requestHash,
      status: "reserved",
      provider: params.policy.provider,
      provider_model: params.policy.providerModel,
      pricing_version: params.pricing.id,
      pricing_snapshot: params.pricing,
      wallet_period_id: wallet.period_id,
      wallet_period_starts_at: wallet.period_starts_at,
      reserved_cost_units: params.maximumCostUnits,
      actual_cost_units: null,
      input_tokens: null,
      cached_input_tokens: null,
      cache_write_tokens: null,
      output_tokens: null,
      reasoning_tokens: null,
      image_input_tokens: null,
      tool_calls: null,
      received_at: now,
      reserved_at: now,
      attempt_count: (releasedRetry?.attempt_count ?? 0) + 1,
      attempt_token: randomUUID(),
      recovery_after: now + AGENT_REQUEST_LEASE_MS,
      provider_in_flight: false,
      status_history: [
        ...(releasedRetry?.status_history ?? []),
        { status: "received", at: now },
        { status: "reserved", at: now },
      ],
      updated_at: now,
    };
    if (releasedRetry) transaction.set(ledgerRef, ledgerDocument);
    else transaction.create(ledgerRef, ledgerDocument);
    return {
      allowed: true,
      reservedCostUnits: params.maximumCostUnits,
      periodEndsAt: wallet.period_ends_at,
      attemptToken: ledgerDocument.attempt_token,
    };
  });
}

interface AttemptIdentity {
  uid: string;
  requestId: string;
  attemptToken?: string;
}

/** An old worker must never update, release, or bill a replacement attempt. */
async function updateAttempt(
  params: AttemptIdentity,
  update: (ledger: LedgerDocument) => Record<string, unknown>,
): Promise<void> {
  const db = getDocumentStore();
  const ref = db.doc(`users/${params.uid}/agentRequests/${params.requestId}`);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const ledger = snapshot.data() as unknown as LedgerDocument | undefined;
    if (!ledger || (params.attemptToken && ledger.attempt_token !== params.attemptToken)) {
      throw new Error("This attempt is no longer available.");
    }
    if (
      ledger.status !== "reserved" &&
      ledger.status !== "running" &&
      ledger.status !== "uncertain"
    ) {
      throw new Error("This attempt has already finished.");
    }
    transaction.update(ref, { ...update(ledger), updated_at: Date.now() });
  });
}

export function markAgentRequestRunning(params: AttemptIdentity): Promise<void> {
  return updateAttempt(params, (ledger) => {
    if (ledger.status !== "reserved") throw new Error("Reservation is not available to run.");
    return {
      status: "running",
      running_at: Date.now(),
      provider_in_flight: true,
      status_history: arrayUnion({ status: "running", at: Date.now() }),
    };
  });
}

/** Commit before each billable call, including prefetched tool continuations. */
export function markAgentProviderDispatch(params: AttemptIdentity): Promise<void> {
  return updateAttempt(params, (ledger) => {
    if (ledger.status !== "running") throw new Error("This attempt is no longer running.");
    return { provider_in_flight: true };
  });
}

/** A provider explicitly rejected this call without charging it. Earlier rounds still count. */
export function markAgentProviderNotCharged(params: AttemptIdentity): Promise<void> {
  return updateAttempt(params, () => ({ provider_in_flight: false }));
}

export function recordAgentUsageCheckpoint(
  params: AttemptIdentity & {
    usage: NormalizedUsage;
    actualCostUnits: number;
  },
): Promise<void> {
  validateCost(params.actualCostUnits);
  validateUsage(params.usage);
  return updateAttempt(params, () => ({
    pending_usage: params.usage,
    pending_cost_units: params.actualCostUnits,
    provider_in_flight: false,
  }));
}

export function recordAgentProviderRequestId(
  params: AttemptIdentity & {
    providerRequestId: string;
  },
): Promise<void> {
  if (!params.providerRequestId) return Promise.resolve();
  return updateAttempt(params, () => ({
    provider_request_id: params.providerRequestId.slice(0, 200),
  }));
}

function validateCost(cost: number): void {
  if (!Number.isSafeInteger(cost) || cost < 0) throw new Error("Invalid cost.");
}

export function validateUsage(usage: NormalizedUsage): void {
  for (const key of [
    "inputTokens",
    "cachedInputTokens",
    "cacheWriteTokens",
    "outputTokens",
    "reasoningTokens",
    "imageInputTokens",
    "toolCalls",
  ] as const) {
    validateCost(usage[key]);
  }
  if (usage.providerReportedCostUnits !== undefined) validateCost(usage.providerReportedCostUnits);
}

async function finishRequest(params: {
  uid: string;
  requestId: string;
  target: "settled" | "released" | "recover";
  actualCostUnits: number;
  attemptToken?: string;
  forceRecovery?: boolean;
  estimatedCostUnits?: number;
  reconciliationEvidence?: string;
  usage?: NormalizedUsage;
  reason?: string;
}): Promise<boolean> {
  const db = getDocumentStore();
  const ledgerRef = db.doc(`users/${params.uid}/agentRequests/${params.requestId}`);
  return db.runTransaction(async (transaction) => {
    const ledgerSnapshot = await transaction.get(ledgerRef);
    if (!ledgerSnapshot.exists) return false;
    const ledger = ledgerSnapshot.data() as unknown as LedgerDocument;
    if (params.attemptToken && ledger.attempt_token !== params.attemptToken) return false;
    const correction = Boolean(
      params.reconciliationEvidence &&
        ledger.status === "settled" &&
        ledger.cost_basis !== "provider" &&
        ledger.reconciliation_required,
    );
    if (
      !correction &&
      ledger.status !== "reserved" &&
      ledger.status !== "running" &&
      !(
        ledger.status === "uncertain" &&
        (params.target !== "released" || params.reconciliationEvidence)
      )
    )
      return false;
    const now = Date.now();
    if (
      params.target === "recover" &&
      !params.forceRecovery &&
      now < (ledger.recovery_after ?? (ledger.updated_at ?? now) + AGENT_REQUEST_LEASE_MS)
    )
      return false;
    let target = params.target === "recover" ? ("settled" as const) : params.target;
    let usage = params.usage;
    let estimated = false;
    let accountedCost = params.target === "settled" ? params.actualCostUnits : 0;
    if (params.target === "recover") {
      if (ledger.status === "reserved" || ledger.provider_in_flight === false) {
        usage = ledger.pending_usage;
        accountedCost = ledger.pending_cost_units ?? 0;
        target = usage ? "settled" : "released";
      } else {
        // The owning handler knows what it sent and received, so its estimate is
        // used. After a crash nothing is known and the whole reservation counts.
        const bound = Math.min(
          params.estimatedCostUnits ?? ledger.reserved_cost_units,
          ledger.reserved_cost_units,
        );
        accountedCost = Math.max(bound, ledger.pending_cost_units ?? 0);
        estimated = true;
      }
    }
    validateCost(accountedCost);
    if (usage) validateUsage(usage);
    const currentWalletRef = db.doc(`users/${params.uid}/agentWallets/current`);
    const currentWalletSnapshot = await transaction.get(currentWalletRef);
    if (!currentWalletSnapshot.exists) throw new Error("Wallet is missing.");
    const currentWallet = currentWalletSnapshot.data() as unknown as WalletDocument;
    const walletRef =
      currentWallet.period_id === ledger.wallet_period_id
        ? currentWalletRef
        : db.doc(`users/${params.uid}/agentWalletPeriods/${ledger.wallet_period_starts_at}`);
    const walletSnapshot =
      walletRef.path === currentWalletRef.path
        ? currentWalletSnapshot
        : await transaction.get(walletRef);
    if (!walletSnapshot.exists) throw new Error("Wallet is missing.");
    const wallet = walletSnapshot.data() as unknown as WalletDocument;
    if (wallet.period_id !== ledger.wallet_period_id) throw new Error("Wallet period mismatch.");
    const reservedToRemove = correction ? 0 : ledger.reserved_cost_units;
    const settledChange = accountedCost - (correction ? (ledger.accounted_cost_units ?? 0) : 0);
    const nextWallet: WalletDocument = {
      ...wallet,
      reserved_units: Math.max(0, wallet.reserved_units - reservedToRemove),
      settled_units: wallet.settled_units + settledChange,
      updated_at: Date.now(),
    };
    transaction.set(walletRef, { ...nextWallet });
    transaction.update(ledgerRef, {
      status: target,
      actual_cost_units: estimated ? null : accountedCost,
      accounted_cost_units: accountedCost,
      cost_basis: !estimated
        ? "provider"
        : params.estimatedCostUnits === undefined
          ? "reservation"
          : "estimate",
      reconciliation_required: estimated,
      ...(params.reconciliationEvidence
        ? {
            reconciliation_evidence: params.reconciliationEvidence.slice(0, 500),
            reconciled_at: now,
          }
        : {}),
      uncovered_cost_units: Math.max(0, accountedCost - ledger.reserved_cost_units),
      input_tokens: usage?.inputTokens ?? null,
      cached_input_tokens: usage?.cachedInputTokens ?? null,
      cache_write_tokens: usage?.cacheWriteTokens ?? null,
      output_tokens: usage?.outputTokens ?? null,
      reasoning_tokens: usage?.reasoningTokens ?? null,
      image_input_tokens: usage?.imageInputTokens ?? null,
      tool_calls: usage?.toolCalls ?? null,
      terminal_reason:
        params.reason?.slice(0, 160) ??
        (params.target === "recover"
          ? estimated
            ? "recovered_with_cost_estimate"
            : "recovered_from_checkpoint"
          : null),
      terminal_at: Date.now(),
      status_history: arrayUnion({ status: target, at: Date.now() }),
      updated_at: Date.now(),
    });
    return true;
  });
}

export function settleAgentRequest(params: {
  uid: string;
  requestId: string;
  actualCostUnits: number;
  usage: NormalizedUsage;
  attemptToken?: string;
}): Promise<boolean> {
  return finishRequest({ ...params, target: "settled" });
}

export function releaseAgentRequest(params: {
  uid: string;
  requestId: string;
  reason: string;
  attemptToken?: string;
}): Promise<boolean> {
  return finishRequest({
    ...params,
    target: "released",
    actualCostUnits: 0,
  });
}

export async function markAgentRequestUncertain(params: {
  uid: string;
  requestId: string;
  reason: string;
  attemptToken?: string;
}): Promise<void> {
  const db = getDocumentStore();
  const ref = db.doc(`users/${params.uid}/agentRequests/${params.requestId}`);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) return;
    if (params.attemptToken && snapshot.get("attempt_token") !== params.attemptToken) return;
    const status = snapshot.get("status") as RequestStatus | undefined;
    if (status === "uncertain") return;
    if (status !== "reserved" && status !== "running") return;
    const now = Date.now();
    transaction.update(ref, {
      status: "uncertain",
      terminal_reason: params.reason.slice(0, 160),
      terminal_at: now,
      updated_at: now,
      reconciliation_required: true,
      status_history: arrayUnion({ status: "uncertain", at: now }),
      reconciliation_marked_at: now,
    });
  });
}

/** Force is restricted to the owning handler after its provider has stopped. */
export function recoverAgentRequest(
  params: AttemptIdentity & { force?: boolean; estimatedCostUnits?: number },
): Promise<boolean> {
  if (params.force && !params.attemptToken)
    throw new Error("Recovery requires the owning attempt token.");
  return finishRequest({
    ...params,
    target: "recover",
    actualCostUnits: 0,
    forceRecovery: params.force,
  });
}

/** Bounded work on each request, with no background job: settles requests that a crash left open. */
export async function recoverStaleAgentRequests(
  uid: string,
  deadline = Date.now() + 5_000,
): Promise<number> {
  const open = await getDocumentStore().findWhereIn(
    `users/${uid}/agentRequests`,
    "status",
    ["reserved", "running", "uncertain"],
    10,
  );
  let recovered = 0;
  for (const document of open) {
    if (Date.now() >= deadline) break;
    const data = document.data() as unknown as LedgerDocument;
    if (
      Date.now() < (data.recovery_after ?? (data.updated_at ?? Date.now()) + AGENT_REQUEST_LEASE_MS)
    )
      continue;
    if (
      await recoverAgentRequest({
        uid,
        requestId: document.id,
        attemptToken: document.get("attempt_token") as string | undefined,
      })
    )
      recovered++;
  }
  return recovered;
}

/** Server/operator only: correct an estimated debit with authoritative evidence. */
export async function reconcileAgentRequest(params: {
  uid: string;
  requestId: string;
  evidence: string;
  resolution: { notCharged: true } | { usage: NormalizedUsage };
}): Promise<boolean> {
  if (!params.evidence.trim()) throw new Error("Provider evidence is required.");
  const snapshot = await getDocumentStore()
    .doc(`users/${params.uid}/agentRequests/${params.requestId}`)
    .get();
  if (!snapshot.exists) throw new Error("The request record is missing.");
  const usage = "usage" in params.resolution ? params.resolution.usage : undefined;
  let cost = 0;
  if (usage) {
    validateUsage(usage);
    const pricing = snapshot.get("pricing_snapshot") as PricingVersion | undefined;
    if (!pricing) throw new Error("Original pricing is unavailable.");
    cost = calculateTokenCost(usage, pricing);
  }
  return finishRequest({
    uid: params.uid,
    requestId: params.requestId,
    attemptToken: snapshot.get("attempt_token") as string | undefined,
    target: usage ? "settled" : "released",
    actualCostUnits: cost,
    usage,
    reconciliationEvidence: params.evidence,
    reason: "reconciled_with_provider_evidence",
  });
}

export async function getAgentUsageSummary(
  uid: string,
  policy: AccountPolicy,
): Promise<UsageSummary> {
  const snapshot = await getDocumentStore().doc(`users/${uid}/agentWallets/current`).get();
  const wallet = walletFor((snapshot.data() ?? {}) as Partial<WalletDocument>, policy, Date.now());
  const usage = {
    spentUsd: wallet.settled_units / COST_UNITS_PER_USD,
    resetsAt: wallet.period_ends_at,
  };
  if (policy.allowanceUnits === null) {
    return {
      ...usage,
      limitUsd: null,
      usedBasisPoints: 0,
      remainingBasisPoints: 10_000,
      exhausted: false,
    };
  }
  const remaining = Math.max(
    0,
    wallet.allowance_units - wallet.settled_units - wallet.reserved_units,
  );
  const remainingBasisPoints = Math.max(
    0,
    Math.min(10_000, Math.floor((remaining * 10_000) / wallet.allowance_units)),
  );
  return {
    ...usage,
    limitUsd: wallet.allowance_units / COST_UNITS_PER_USD,
    usedBasisPoints: 10_000 - remainingBasisPoints,
    remainingBasisPoints,
    exhausted: remaining === 0,
  };
}
