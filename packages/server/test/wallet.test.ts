import { expect, it } from "vitest";
import { estimateInterruptedCost, pricingFor } from "../src/api/_lib/agent/pricing.js";
import {
  getAgentUsageSummary,
  markAgentRequestRunning,
  recordAgentUsageCheckpoint,
  recoverAgentRequest,
  recoverStaleAgentRequests,
  releaseAgentRequest,
  reserveAgentRequest,
  settleAgentRequest,
} from "../src/api/_lib/agent/wallet.js";
import { emptyUsage } from "../src/api/_lib/providers/responses.js";
import { getDocumentStore } from "../src/runtime.js";
import { policyWith, settingsWith, useRuntime } from "./helpers.js";

const USD = 1_000_000_000_000;
const policy = policyWith({ allowanceUnits: 10 * USD });
const uid = "local";
useRuntime(settingsWith({ pricing: { "test-model": { inputPerMTok: 1, outputPerMTok: 10 } } }));

const reserve = (requestId: string, usd: number, requestHash = "hash") =>
  reserveAgentRequest({
    uid,
    requestId,
    requestHash,
    policy,
    pricing: pricingFor("openai", "test-model"),
    maximumCostUnits: usd * USD,
  });
const spent = async () => (await getAgentUsageSummary(uid, policy)).spentUsd;

it("counts what a reply really cost and gives the rest of the reservation back", async () => {
  const result = await reserve("a", 6);
  expect(result.allowed).toBe(true);
  expect(await reserve("b", 6)).toMatchObject({ allowed: false, reason: "allowance_exhausted" });
  await settleAgentRequest({ uid, requestId: "a", actualCostUnits: USD, usage: emptyUsage() });
  expect(await spent()).toBe(1);
  expect((await reserve("b", 6)).allowed).toBe(true);
});

it("lets two requests that arrive together spend only what is left once", async () => {
  const results = await Promise.all([reserve("a", 6), reserve("b", 6)]);
  expect(results.filter((result) => result.allowed)).toHaveLength(1);
});

it("never charges the same request twice", async () => {
  await reserve("a", 1);
  expect(await reserve("a", 1)).toMatchObject({ allowed: false, reason: "duplicate_request" });
  expect(await reserve("a", 1, "other")).toMatchObject({ reason: "idempotency_conflict" });
  await releaseAgentRequest({ uid, requestId: "a", reason: "not_charged" });
  expect((await reserve("a", 1)).allowed).toBe(true);
  expect(await spent()).toBe(0);
});

it("books an estimate for a stopped reply, not the whole reservation", async () => {
  const result = await reserve("a", 6);
  if (!result.allowed) throw new Error("expected a reservation");
  const attempt = { uid, requestId: "a", attemptToken: result.attemptToken };
  await markAgentRequestRunning(attempt);
  await recoverAgentRequest({ ...attempt, force: true, estimatedCostUnits: 0.02 * USD });
  expect(await spent()).toBeCloseTo(0.02);
  expect((await reserve("b", 9)).allowed).toBe(true);
});

it("never books a stopped reply below what the provider confirmed, or above the reservation", async () => {
  for (const [requestId, estimate, expected] of [
    ["a", 0, 0.5],
    ["b", 50, 1],
  ] as const) {
    const before = await spent();
    const result = await reserve(requestId, 1);
    if (!result.allowed) throw new Error("expected a reservation");
    const attempt = { uid, requestId, attemptToken: result.attemptToken };
    await markAgentRequestRunning(attempt);
    if (requestId === "a") {
      await recordAgentUsageCheckpoint({
        ...attempt,
        usage: emptyUsage(),
        actualCostUnits: 0.5 * USD,
      });
      await getDocumentStore()
        .doc(`users/${uid}/agentRequests/a`)
        .set({ provider_in_flight: true }, { merge: true });
    }
    await recoverAgentRequest({ ...attempt, force: true, estimatedCostUnits: estimate * USD });
    expect((await spent()) - before).toBeCloseTo(expected);
  }
});

it("settles a request that a crash left open for its full reservation", async () => {
  const result = await reserve("a", 2);
  if (!result.allowed) throw new Error("expected a reservation");
  await markAgentRequestRunning({ uid, requestId: "a", attemptToken: result.attemptToken });
  expect(await recoverStaleAgentRequests(uid)).toBe(0);
  await getDocumentStore()
    .doc(`users/${uid}/agentRequests/a`)
    .set({ recovery_after: 1 }, { merge: true });
  expect(await recoverStaleAgentRequests(uid)).toBe(1);
  expect(await spent()).toBe(2);
});

it("estimates an interrupted reply from its text or its running time, whichever is larger", () => {
  const pricing = pricingFor("openai", "test-model");
  const cost = (receivedCharacters: number, elapsedMs: number) =>
    estimateInterruptedCost(
      { inputTokens: 1_000_000, receivedCharacters, elapsedMs, maximumOutputTokens: 1_000 },
      pricing,
    ) / USD;
  expect(cost(0, 0)).toBeCloseTo(1);
  expect(cost(300, 0)).toBeCloseTo(1.001);
  expect(cost(300, 2_000)).toBeCloseTo(1.002);
  expect(cost(0, 60_000)).toBeCloseTo(1.01);
});
