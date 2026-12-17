/** Problems the person can fix, so the interface can say how. */
export type ProviderFailureCode =
  "provider_unfunded" | "provider_key_rejected" | "provider_model_unknown" | "provider_unreachable";

export class ProviderRequestError extends Error {
  constructor(
    message: string,
    readonly chargePossible: boolean,
    readonly providerStatus?: number,
    readonly failureCode?: ProviderFailureCode,
  ) {
    super(message);
    this.name = "ProviderRequestError";
  }
}

function parsedBody(detail: unknown): unknown {
  if (typeof detail !== "string") return detail;
  try {
    return JSON.parse(detail) as unknown;
  } catch {
    return undefined;
  }
}

/** Classify explicit rejections without exposing provider response bodies. */
export function providerFailureCode(
  status: number | undefined,
  detail: unknown,
): ProviderFailureCode | undefined {
  if (status === undefined || status >= 500) return undefined;
  const parsed = parsedBody(detail);
  // Gemini wraps its error in a list.
  const record = recordValue(Array.isArray(parsed) ? parsed[0] : parsed);
  const error = recordValue(record?.error) ?? record;
  const message =
    typeof error?.message === "string"
      ? error.message
      : typeof record?.error === "string"
        ? record.error
        : "";
  if (
    status === 402 ||
    error?.code === "insufficient_quota" ||
    /credit balance is too low|insufficient (?:api )?(?:credits|balance)/i.test(message)
  )
    return "provider_unfunded";
  if (status === 401 || /api key not valid|(?:invalid|incorrect) api key/i.test(message))
    return "provider_key_rejected";
  if (status === 404 || /model.*(?:not found|does not exist|not a valid)/i.test(message))
    return "provider_model_unknown";
  return undefined;
}

export async function* parseSse(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<Record<string, unknown>> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const parseBlock = (block: string): Record<string, unknown> | null => {
    const payload = block
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim())
      .join("\n");
    if (!payload || payload === "[DONE]") return null;
    try {
      const parsed: unknown = JSON.parse(payload);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      throw new ProviderRequestError("Provider returned malformed stream data.", true);
    }
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      buffer = buffer.replace(/\r\n/g, "\n");
      const blocks = buffer.split("\n\n");
      buffer = blocks.pop() ?? "";
      for (const block of blocks) {
        const parsed = parseBlock(block);
        if (parsed) yield parsed;
      }
    }
    buffer += decoder.decode();
    const finalEvent = parseBlock(buffer.trim());
    if (finalEvent) yield finalEvent;
  } finally {
    // Also release the connection when the consumer stops at response.completed.
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export function numberValue(value: unknown): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

export function recordValue(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}
