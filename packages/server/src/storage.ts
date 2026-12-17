import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  defaultSettings,
  PROVIDER_IDS,
  type ProviderId,
  type Settings,
  settingsSchema,
} from "@marsh002/core";

function writePrivateFile(file: string, content: string): void {
  // Write next to the target and swap, so a crash can never leave half a file behind.
  const temporary = `${file}.tmp`;
  writeFileSync(temporary, content, { mode: 0o600 });
  chmodSync(temporary, 0o600);
  renameSync(temporary, file);
}

function readJson(file: string): unknown {
  if (!existsSync(file)) return undefined;
  try {
    return JSON.parse(readFileSync(file, "utf8")) as unknown;
  } catch {
    return undefined;
  }
}

/** JSON settings file validated by the shared schema. Never holds secrets. */
export class SettingsStore {
  private readonly file: string;
  private cached: Settings | undefined;
  constructor(dataDir: string) {
    mkdirSync(dataDir, { recursive: true });
    this.file = join(dataDir, "settings.json");
  }

  get(): Settings {
    if (!this.cached) {
      const parsed = settingsSchema.safeParse(readJson(this.file) ?? {});
      this.cached = parsed.success ? parsed.data : defaultSettings;
    }
    return this.cached;
  }

  set(settings: Settings): Settings {
    const parsed = settingsSchema.parse(settings);
    writePrivateFile(this.file, `${JSON.stringify(parsed, null, 2)}\n`);
    this.cached = parsed;
    return parsed;
  }
}

export type KeySource = "environment" | "file" | null;

const KEY_VARIABLES: Record<Exclude<ProviderId, "echo">, string> = {
  anthropic: "ANTHROPIC_API_KEY",
  openai: "OPENAI_API_KEY",
  xai: "XAI_API_KEY",
  ollama: "OLLAMA_API_KEY",
  lmstudio: "LMSTUDIO_API_KEY",
  gemini: "GEMINI_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
  groq: "GROQ_API_KEY",
  mistral: "MISTRAL_API_KEY",
  deepseek: "DEEPSEEK_API_KEY",
  compatible: "MARSH002_COMPATIBLE_API_KEY",
};

/** Provider API keys. An environment variable wins; otherwise a 0600 file in the data directory. */
export class SecretStore {
  private readonly file: string;
  constructor(
    dataDir: string,
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {
    mkdirSync(dataDir, { recursive: true });
    this.file = join(dataDir, "secrets.json");
  }

  private saved(): Partial<Record<ProviderId, string>> {
    const data = readJson(this.file);
    const keys = data && typeof data === "object" && "apiKeys" in data ? data.apiKeys : undefined;
    if (!keys || typeof keys !== "object") return {};
    return Object.fromEntries(
      Object.entries(keys).filter(
        ([id, key]) =>
          (PROVIDER_IDS as readonly string[]).includes(id) && typeof key === "string" && key,
      ),
    );
  }

  getApiKey(provider: ProviderId): string | undefined {
    if (provider === "echo") return undefined;
    return this.env[KEY_VARIABLES[provider]]?.trim() || this.saved()[provider];
  }

  source(provider: ProviderId): KeySource {
    if (provider === "echo") return null;
    if (this.env[KEY_VARIABLES[provider]]?.trim()) return "environment";
    return this.saved()[provider] ? "file" : null;
  }

  setApiKey(provider: ProviderId, apiKey: string | null): void {
    const apiKeys = this.saved();
    if (apiKey) apiKeys[provider] = apiKey;
    else delete apiKeys[provider];
    writePrivateFile(this.file, `${JSON.stringify({ apiKeys })}\n`);
  }
}
