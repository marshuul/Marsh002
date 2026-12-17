import { useCallback, useState } from "react";
import type { MshDropdownItem } from "../components/ui/MshDropdown";
import { useAuth } from "../contexts/AuthContext";
import { useTranslation } from "../lib/i18n";
import type { ConfigurableProvider } from "../lib/providers";
import { fetchModels, type ListedModel, ModelListError } from "../services/models";

const PROBLEMS: Record<string, string> = {
  provider_not_configured: "models.needsKey",
  provider_key_rejected: "agent.providerKeyRejected",
  provider_unreachable: "agent.providerUnreachable",
};

type Lists = Partial<Record<ConfigurableProvider, ListedModel[] | { problem: string }>>;

/** Menu entries for the models of any provider. Call `load` when the menu opens. */
export function useModelItems() {
  const { t } = useTranslation();
  const { settings, updateSettings } = useAuth();
  const { providers } = settings;
  const [lists, setLists] = useState<Lists>({});

  const load = useCallback(
    (provider: ConfigurableProvider) => {
      const address = {
        ollama: providers.ollamaBaseUrl,
        lmstudio: providers.lmstudioBaseUrl,
        compatible: providers.compatibleBaseUrl,
      }[provider as string];
      fetchModels(provider, address).then(
        (models) => setLists((current) => ({ ...current, [provider]: models })),
        (error: unknown) => {
          const code = error instanceof ModelListError ? error.code : "";
          const problem = PROBLEMS[code] ?? "models.failed";
          setLists((current) => ({ ...current, [provider]: { problem } }));
        },
      );
    },
    [providers.ollamaBaseUrl, providers.lmstudioBaseUrl, providers.compatibleBaseUrl],
  );

  const choose = (provider: ConfigurableProvider, model: string) =>
    updateSettings((current) => ({
      ...current,
      providers: {
        ...current.providers,
        default: provider,
        models: { ...current.providers.models, [provider]: model },
      },
    }));

  const itemsFor = (provider: ConfigurableProvider): MshDropdownItem[] => {
    const list = lists[provider];
    const current = providers.default === provider ? providers.models[provider] : "";
    if (!list) return [{ key: "loading", label: t("models.loading"), disabled: true }];
    if (!Array.isArray(list)) return [{ key: "problem", label: t(list.problem), disabled: true }];
    if (!list.length) return [{ key: "none", label: t("models.none"), disabled: true }];
    return list.map(({ id, name }) => ({
      key: id,
      label: name ?? id,
      active: id === current,
      onClick: () => choose(provider, id),
    }));
  };

  return { load, itemsFor };
}
