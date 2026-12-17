import {
  COMPATIBLE_PROVIDERS,
  type ProviderId,
  providerIdSchema,
  THINKING_LEVELS,
  type ThinkingLevel,
} from "@marsh002/core";
import type { ApiRequest, ApiResponse } from "../http.js";
import { runtime } from "../runtime.js";
import { type CompatibleProviderId, compatibleBaseUrl } from "./_lib/agent/modelConfig.js";
import { providerFailureCode, recordValue } from "./_lib/providers/provider.js";

type Effort = Exclude<ThinkingLevel, "auto">;

export interface ListedModel {
  id: string;
  /** A nicer name, when the provider gives one. */
  name?: string;
  /** When it came out, in seconds, where the provider says so. */
  created?: number;
  /** The thinking levels it takes, where that is known. Empty means none. */
  efforts?: Effort[];
}

const TIMEOUT_MS = 15_000;
const MAX_MODELS = 1_000;

/** Providers list everything they run. These kinds can't hold a conversation. */
const NOT_FOR_CHAT =
  /embed|whisper|tts|speech|transcri|dall-e|imagen|veo|sora|moderation|realtime|rerank|[-_]image(?:[-_]|$)|gpt-image|grok-imagine|native-audio|[-_]live(?:[-_]|$)|lyria|aqa|babbage|davinci|[-_]ocr|guard/i;

function listRequest(provider: ProviderId): { url: string; headers: Record<string, string> } {
  const key = runtime().secrets.getApiKey(provider);
  if (provider === "anthropic")
    return {
      url: "https://api.anthropic.com/v1/models?limit=1000",
      headers: { "x-api-key": key ?? "", "anthropic-version": "2023-06-01" },
    };
  const base =
    provider === "openai"
      ? "https://api.openai.com/v1"
      : provider === "xai"
        ? "https://api.x.ai/v1"
        : compatibleBaseUrl(provider as CompatibleProviderId);
  return { url: `${base}/models`, headers: key ? { Authorization: `Bearer ${key}` } : {} };
}

/** Claude and OpenRouter say what each model can do. OpenAI only documents it. */
function knownEfforts(provider: ProviderId, entry: Record<string, unknown>): Effort[] | undefined {
  const levels = THINKING_LEVELS.filter((level): level is Effort => level !== "auto");
  if (provider === "anthropic") {
    const effort = recordValue(recordValue(entry.capabilities)?.effort);
    if (!effort) return undefined;
    return levels.filter((level) => recordValue(effort[level])?.supported === true);
  }
  if (provider === "openrouter" && Array.isArray(entry.supported_parameters))
    return entry.supported_parameters.includes("reasoning") ? undefined : [];
  if (provider === "openai" && typeof entry.id === "string") {
    if (/^(?:gpt-[34]|chatgpt)/.test(entry.id)) return [];
    if (/^gpt-(?:5\.[2-9]|[6-9])/.test(entry.id)) return ["low", "medium", "high", "xhigh"];
  }
  return undefined;
}

function createdAt(entry: Record<string, unknown>): number | undefined {
  if (typeof entry.created === "number") return entry.created;
  const time = typeof entry.created_at === "string" ? Date.parse(entry.created_at) : Number.NaN;
  return Number.isNaN(time) ? undefined : Math.floor(time / 1000);
}

/** Turns a provider's answer into names the chat can use, in a stable, readable order. */
export function parseModels(provider: ProviderId, body: unknown): ListedModel[] {
  const list = recordValue(body)?.data;
  if (!Array.isArray(list)) return [];
  const models = new Map<string, ListedModel>();
  for (const item of list.slice(0, MAX_MODELS)) {
    const entry = recordValue(item);
    if (typeof entry?.id !== "string") continue;
    // Gemini writes "models/gemini-…" here but expects the short name in a chat.
    const id = entry.id.replace(/^models\//, "");
    if (!id || id.length > 200 || NOT_FOR_CHAT.test(id)) continue;
    const label = entry.display_name ?? entry.name;
    const created = createdAt(entry);
    const efforts = knownEfforts(provider, entry);
    models.set(id, {
      id,
      ...(created === undefined ? {} : { created }),
      ...(efforts ? { efforts } : {}),
      ...(typeof label === "string" && label !== id && label.length <= 200 ? { name: label } : {}),
    });
  }
  return [...models.values()].sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
}

/** GET lists the models of one provider. The key is added here, so the browser never needs it. */
export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  const parsed = providerIdSchema.exclude(["echo"]).safeParse(req.query.provider);
  if (!parsed.success) {
    res.status(400).json({ error: "Unknown provider" });
    return;
  }
  const provider = parsed.data;
  const keyless = provider === "compatible" || COMPATIBLE_PROVIDERS[provider as "ollama"]?.local;
  if (!keyless && !runtime().secrets.getApiKey(provider)) {
    res.status(400).json({ code: "provider_not_configured" });
    return;
  }

  let request: ReturnType<typeof listRequest>;
  try {
    request = listRequest(provider);
  } catch {
    res.status(400).json({ code: "provider_not_configured" });
    return;
  }
  let response: Response;
  try {
    response = await fetch(request.url, {
      headers: request.headers,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    res.status(502).json({ code: "provider_unreachable" });
    return;
  }
  const text = await response.text().catch(() => "");
  if (!response.ok) {
    res.status(502).json({ code: providerFailureCode(response.status, text) ?? "provider_error" });
    return;
  }
  try {
    res.status(200).json({ models: parseModels(provider, JSON.parse(text)) });
  } catch {
    res.status(502).json({ code: "provider_error" });
  }
}
