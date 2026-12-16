export class ProviderRequestError extends Error {
  constructor(
    message: string,
    readonly chargePossible: boolean,
    readonly providerStatus?: number,
    readonly failureCode?: "provider_unfunded",
  ) {
    super(message);
    this.name = "ProviderRequestError";
  }
}

/** Classify explicit billing rejections without exposing provider response bodies. */
export function providerFailureCode(
  status: number | undefined,
  detail: unknown,
): "provider_unfunded" | undefined {
  if (status === undefined || status >= 500) return undefined;
  let body = detail;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body) as unknown;
    } catch {
      return undefined;
    }
  }
  const record = recordValue(body);
  const error = recordValue(record?.error) ?? record;
  const message = typeof error?.message === "string" ? error.message : "";
  return error?.code === "insufficient_quota" ||
    /credit balance is too low|insufficient (?:api )?credits/i.test(message)
    ? "provider_unfunded"
    : undefined;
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
