import type { Settings } from "@marsh002/core";
import type { ProviderId } from "../types/agent";

/** Where a provider's key comes from. Keys themselves are never sent to the browser. */
export type KeySource = "environment" | "file" | null;

export interface SettingsResponse {
  settings: Settings;
  keys: Record<ProviderId, KeySource>;
}

async function request(path: string, init?: RequestInit): Promise<SettingsResponse> {
  const response = await fetch(path, init);
  if (!response.ok) throw new Error(`Settings request failed (${response.status})`);
  return (await response.json()) as SettingsResponse;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const fetchSettings = (): Promise<SettingsResponse> => request("/api/settings");
export const saveSettings = (settings: Settings): Promise<SettingsResponse> =>
  request("/api/settings", json("PUT", settings));
/** Pass null to remove the saved key. */
export const saveApiKey = (
  provider: ProviderId,
  apiKey: string | null,
): Promise<SettingsResponse> => request("/api/settings/key", json("PUT", { provider, apiKey }));
