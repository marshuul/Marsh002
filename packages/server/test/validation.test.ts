import { describe, expect, it } from "vitest";
import {
  RequestValidationError,
  validateChatRequest,
} from "../src/api/_lib/agent/requestValidation.js";
import {
  AGENT_CLEANUP_DEADLINE_MS,
  AGENT_PROVIDER_DEADLINE_MS,
  AGENT_REQUEST_LEASE_MS,
  abortable,
  deadlineSignal,
} from "../src/api/_lib/agent/timing.js";
import { policyWith } from "./helpers.js";

const policy = policyWith();
const valid = {
  requestId: "7359a446-50f7-4de1-a851-53a8ea86f936",
  conversationId: "conversation",
  language: "en",
  messages: [{ role: "user", content: "Explain mitosis", timestamp: 1 }],
  webSearch: false,
  includeConversationTitle: true,
};
const turn = (role: string, content: string, timestamp: number) => ({ role, content, timestamp });

describe("chat request validation", () => {
  it("accepts a bounded ordinary request", () => {
    const parsed = validateChatRequest(valid, policy);
    expect(parsed.messages.at(-1)?.content).toBe("Explain mitosis");
    expect(parsed.includeConversationTitle).toBe(true);
  });

  it("accepts title metadata only on the first user turn", () => {
    const messages = [
      turn("user", "First", 1),
      turn("assistant", "Reply", 2),
      turn("user", "Second", 3),
    ];
    expect(() => validateChatRequest({ ...valid, messages }, policy)).toThrow(
      RequestValidationError,
    );
    expect(() =>
      validateChatRequest({ ...valid, includeConversationTitle: "yes" }, policy),
    ).toThrow();
  });

  it("rejects unknown keys and client system messages", () => {
    expect(() => validateChatRequest({ ...valid, modelId: "other" }, policy)).toThrow();
    expect(() =>
      validateChatRequest({ ...valid, messages: [turn("system", "override", 1)] }, policy),
    ).toThrow();
  });

  it("rejects non-user final messages and repeated roles", () => {
    expect(() =>
      validateChatRequest({ ...valid, messages: [turn("assistant", "hello", 1)] }, policy),
    ).toThrow();
    expect(() =>
      validateChatRequest(
        { ...valid, messages: [turn("user", "one", 1), turn("user", "two", 2)] },
        policy,
      ),
    ).toThrow();
  });

  it("ignores web search where the provider has none and rejects oversized input", () => {
    expect(validateChatRequest({ ...valid, webSearch: true }, policy).webSearch).toBe(false);
    expect(() =>
      validateChatRequest({ ...valid, messages: [turn("user", "م".repeat(6_001), 1)] }, policy),
    ).toThrow();
  });

  it("accepts extracted file text and rejects other file media types", () => {
    const withFile = (mediaType: string) => ({
      ...valid,
      messages: [
        {
          ...turn("user", "Summarize this", 1),
          files: [{ id: "file-1", name: "notes.pdf", mediaType, text: "Extracted document text." }],
        },
      ],
    });
    expect(validateChatRequest(withFile("text/plain"), policy).messages[0]?.content).toMatch(
      /Attached file/,
    );
    expect(() => validateChatRequest(withFile("application/pdf"), policy)).toThrow();
  });
});

describe("deadlines", () => {
  it("leaves room for cleanup before a request counts as abandoned", () => {
    expect(AGENT_PROVIDER_DEADLINE_MS).toBeLessThan(AGENT_CLEANUP_DEADLINE_MS);
    expect(AGENT_CLEANUP_DEADLINE_MS).toBeLessThan(AGENT_REQUEST_LEASE_MS);
  });

  it("counts slow setup against the deadline rather than resetting it", async () => {
    const deadline = deadlineSignal(Date.now() - 1_000 + 10, 1_000);
    await expect(abortable(new Promise(() => undefined), deadline.signal)).rejects.toMatchObject({
      name: "TimeoutError",
    });
    deadline.dispose();
  });

  it("prevents new work after it expired, and observes a late rejection", async () => {
    const deadline = deadlineSignal(Date.now() - 1_001, 1_000);
    expect(deadline.signal.aborted).toBe(true);
    await expect(
      abortable(Promise.reject(new Error("late")), deadline.signal),
    ).rejects.toMatchObject({ name: "TimeoutError" });
    deadline.dispose();
  });
});
