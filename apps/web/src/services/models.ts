import type { ConfigurableProvider } from "../lib/providers";

export interface ListedModel {
  id: string;
  name?: string;
}

/** Why a list couldn't be loaded, in the same codes as a chat request. */
export class ModelListError extends Error {
  constructor(readonly code: string) {
    super(`Model list failed (${code})`);
  }
}

const lists = new Map<string, Promise<ListedModel[]>>();

async function request(provider: ConfigurableProvider): Promise<ListedModel[]> {
  const response = await fetch(`/api/models?provider=${provider}`);
  const body = (await response.json().catch(() => ({}))) as {
    models?: ListedModel[];
    code?: string;
  };
  if (!response.ok || !body.models) throw new ModelListError(body.code ?? "provider_error");
  return body.models;
}

/** Loads a provider's models once per address. A failed attempt is forgotten, so it can be retried. */
export function fetchModels(provider: ConfigurableProvider, address = ""): Promise<ListedModel[]> {
  const key = `${provider} ${address}`;
  const known = lists.get(key);
  if (known) return known;
  const list = request(provider);
  lists.set(key, list);
  list.catch(() => lists.delete(key));
  return list;
}

/** Another key can have access to other models. */
export function forgetModels(): void {
  lists.clear();
}
