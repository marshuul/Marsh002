import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DocumentStore } from "./documentStore.js";
import { SecretStore, SettingsStore } from "./storage.js";

export interface Runtime {
  store: DocumentStore;
  settings: SettingsStore;
  secrets: SecretStore;
}

let current: Runtime | undefined;

export function openRuntime(dataDir: string, env?: NodeJS.ProcessEnv): Runtime {
  mkdirSync(dataDir, { recursive: true });
  return {
    store: new DocumentStore(join(dataDir, "marsh002.sqlite")),
    settings: new SettingsStore(dataDir),
    secrets: new SecretStore(dataDir, env),
  };
}

/** The server process serves one data directory. Request handlers read it through `runtime()`. */
export function setRuntime(next: Runtime | undefined): void {
  current = next;
}

export function runtime(): Runtime {
  if (!current) throw new Error("The server runtime has not been started.");
  return current;
}

export const getDocumentStore = (): DocumentStore => runtime().store;

/** There is exactly one local user, so every record lives under the same owner id. */
export const LOCAL_USER_ID = "local";
