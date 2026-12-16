import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defaultSettings, type Settings } from "@marsh002/core";
import { afterEach, beforeEach } from "vitest";
import type { AccountPolicy, NormalizedStreamEvent } from "../src/api/_lib/agent/types.js";
import { openRuntime, setRuntime } from "../src/runtime.js";

/** A fresh data directory for every test. Never touches the real one or a real key. */
export function useDataDir(): { path: string } {
  const directory = { path: "" };
  beforeEach(() => {
    directory.path = mkdtempSync(join(tmpdir(), "marsh002-test-"));
  });
  afterEach(() => rmSync(directory.path, { recursive: true, force: true }));
  return directory;
}

export function settingsWith(changes: {
  providers?: Partial<Settings["providers"]>;
  limits?: Partial<Settings["limits"]>;
  pricing?: Settings["pricing"];
}): Settings {
  return {
    ...defaultSettings,
    providers: { ...defaultSettings.providers, ...changes.providers },
    limits: { ...defaultSettings.limits, ...changes.limits },
    pricing: changes.pricing ?? {},
  };
}

/** Runs code that reads `runtime()` without starting a server. */
export function useRuntime(settings: Settings, env: NodeJS.ProcessEnv = {}): void {
  const directory = useDataDir();
  let runtime: ReturnType<typeof openRuntime>;
  beforeEach(() => {
    runtime = openRuntime(directory.path, env);
    runtime.settings.set(settings);
    setRuntime(runtime);
  });
  afterEach(() => {
    setRuntime(undefined);
    runtime.store.close();
  });
}

export async function collect(
  events: AsyncIterable<NormalizedStreamEvent>,
): Promise<NormalizedStreamEvent[]> {
  const result: NormalizedStreamEvent[] = [];
  for await (const event of events) result.push(event);
  return result;
}

export function policyWith(changes: Partial<AccountPolicy> = {}): AccountPolicy {
  return {
    provider: "openai",
    providerModel: "test-model",
    allowanceUnits: null,
    capabilities: { persistentMemory: true, webSearch: false, attachments: true },
    requestLimits: {
      maximumMessages: 20,
      maximumMessageCharacters: 6_000,
      maximumMessageBytes: 12 * 1024,
      maximumCombinedCharacters: 16_000,
      maximumCombinedBytes: 24 * 1024,
      maximumConservativeInputTokens: 28_000,
      maximumOutputTokens: 1_536,
      maximumImagesPerRequest: 1,
      maximumFilesPerRequest: 1,
    },
    rateLimits: { requestsPerMinute: 4, requestsPerHour: 30, maximumRunningRequests: 1 },
    ...changes,
  };
}
