import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defaultSettings, type Settings, settingsSchema } from "@marsh002/core";

/** JSON settings file validated by the shared schema. Never holds secrets. */
export class SettingsStore {
  private readonly file: string;
  constructor(dataDir: string) {
    mkdirSync(dataDir, { recursive: true });
    this.file = join(dataDir, "settings.json");
  }

  get(): Settings {
    if (!existsSync(this.file)) return defaultSettings;
    try {
      return settingsSchema.parse(JSON.parse(readFileSync(this.file, "utf8")));
    } catch {
      return defaultSettings;
    }
  }

  set(settings: Settings): Settings {
    const parsed = settingsSchema.parse(settings);
    writeFileSync(this.file, `${JSON.stringify(parsed, null, 2)}\n`, { mode: 0o600 });
    return parsed;
  }
}

/**
 * Provider API key storage. The env var wins; otherwise a 0600 file in the data
 * directory. The desktop app swaps this for OS-keychain-backed storage.
 */
export class SecretStore {
  private readonly file: string;
  constructor(
    dataDir: string,
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {
    mkdirSync(dataDir, { recursive: true });
    this.file = join(dataDir, "secrets.json");
  }

  getApiKey(): string | undefined {
    if (this.env.MARSH002_API_KEY) return this.env.MARSH002_API_KEY;
    if (!existsSync(this.file)) return undefined;
    try {
      const data = JSON.parse(readFileSync(this.file, "utf8")) as { apiKey?: string };
      return data.apiKey || undefined;
    } catch {
      return undefined;
    }
  }

  setApiKey(apiKey: string | null): void {
    writeFileSync(this.file, JSON.stringify({ apiKey: apiKey ?? "" }), { mode: 0o600 });
    chmodSync(this.file, 0o600);
  }
}
