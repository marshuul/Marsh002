import type { ThinkingLevel } from "@marsh002/core";
import type { ListedModel } from "../services/models";
import type { ConfigurableProvider } from "./providers";

/** The models each company is known for. Without an entry, the newest ones count. */
const MAIN: Partial<Record<ConfigurableProvider, RegExp>> = {
  anthropic: /^claude/,
  openai: /^(?:gpt-|o)\d/,
  gemini: /^gemini/,
  xai: /^grok/,
  openrouter: /^(?:anthropic\/claude|openai\/gpt-\d|google\/gemini|x-ai\/grok)/,
};
const SPECIALIZED = /codex|code|computer|research|robotic|search|customtools|nano|lite|fast/;
const DATE = /-(?:\d{8}|\d{4}-\d{2}-\d{2})(?!\d)/;

/** "claude-opus-5-5" is [5, 5]. Sizes such as 70b and dates are not versions. */
function version(id: string): number[] {
  const found = id.replace(DATE, "").match(/(?<!\d)\d{1,2}(?:[.-]\d{1,2})*(?!\w)/);
  return found ? found[0].split(/[.-]/).map(Number) : [];
}

function compareVersions(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (b[i] ?? -1) - (a[i] ?? -1);
    if (difference) return difference;
  }
  return 0;
}

/** Versions of the same model share a family, so a menu only needs the newest of them. */
function family(provider: ConfigurableProvider, id: string): string {
  if (provider === "openrouter") return id.split("/")[0] ?? id;
  return id
    .replace(DATE, "")
    .replace(/-(?:preview|latest|exp)\b.*/, "")
    .replace(/\d+(?:[.-]\d+)*/g, "#");
}

/**
 * A short list to choose from. Providers don't say which models are popular, so this takes the
 * newest of each main family. The model in use is always part of it.
 */
export function topModels(
  provider: ConfigurableProvider,
  models: ListedModel[],
  current: string,
  count = 4,
): ListedModel[] {
  const main = MAIN[provider];
  const rank = (id: string) => (main && !main.test(id) ? 2 : 0) + (SPECIALIZED.test(id) ? 1 : 0);
  const sorted = [...models].sort(
    (a, b) =>
      rank(a.id) - rank(b.id) ||
      (main ? 0 : (b.created ?? 0) - (a.created ?? 0)) ||
      compareVersions(version(a.id), version(b.id)) ||
      a.id.length - b.id.length,
  );
  const families = new Set<string>();
  const top = sorted.filter(({ id }) => {
    const name = family(provider, id);
    return !families.has(name) && families.add(name);
  });
  const chosen = models.find(({ id }) => isSameModel(id, current));
  const short = top.slice(0, count);
  if (!chosen || short.includes(chosen)) return short;
  return [chosen, ...short.slice(0, count - 1)];
}

/** Ollama lists "gemma:latest" for a model that can also be called "gemma". */
export const isSameModel = (listed: string, saved: string): boolean =>
  listed === saved || listed === `${saved}:latest`;

/** The levels a model offers. "auto" always works, because it sends nothing. */
export const effortLevels = (model?: ListedModel): ThinkingLevel[] => [
  "auto",
  ...(model?.efforts ?? (["low", "medium", "high"] as const)),
];

const SPELLINGS: Record<string, string> = {
  deepseek: "DeepSeek",
  gpt: "GPT",
  oss: "OSS",
  glm: "GLM",
  vl: "VL",
  it: "IT",
};

/** "gemini-4-hydrogen" becomes "Gemini 4 Hydrogen". Only for show: requests need the real id. */
export function prettyModelName(id: string): string {
  const words = (id.split("/").at(-1) || id)
    .replace(/:latest$/, "")
    .replace(DATE, "")
    // "llama3.1" is a name and a version, unlike "o3" or "r2".
    .replace(/([a-z]{3,})(?=\d)/gi, "$1-")
    // "opus-5-5" means version 5.5.
    .replace(/(?<![\w.])(\d{1,2})-(\d{1,2})(?![\w.])/g, "$1.$2")
    .split(/[-_:\s]+/)
    .filter(Boolean);
  return words
    .map((word) => {
      const lower = word.toLowerCase();
      if (SPELLINGS[lower]) return SPELLINGS[lower];
      // Sizes such as 70b, and "o3", which its maker writes small.
      if (/^\d+(?:\.\d+)?[bkm]$/.test(lower)) return word.toUpperCase();
      return /^o\d/.test(word) ? word : word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}
