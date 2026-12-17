import { DEFAULT_CLAUDE_MODEL, isLocalProvider } from "@marsh002/core";
import { useCallback, useState } from "react";
import ProviderLogo from "../components/logo/ProviderLogo";
import type { MshDropdownItem } from "../components/ui/MshDropdown";
import { useAuth } from "../contexts/AuthContext";
import { useTranslation } from "../lib/i18n";
import { effortLevels, isSameModel, topModels } from "../lib/models";
import { type ConfigurableProvider, PROVIDER_CHOICES, providerLabel } from "../lib/providers";
import { fetchModels, type ListedModel, ModelListError } from "../services/models";

type ModelList = ListedModel[] | { problem: string };

/** How many installed models of another app the menu shows before "More Models". */
const MAX_LOCAL = 4;

/** Menu entries for the models of every provider that is set up. Call `load` before showing them. */
export function useModelMenu() {
  const { t } = useTranslation();
  const { settings, keys, updateSettings } = useAuth();
  const { providers } = settings;
  const [lists, setLists] = useState<Partial<Record<ConfigurableProvider, ModelList>>>({});
  const current = providers.default === "echo" ? null : providers.default;

  const savedModel = (id: ConfigurableProvider) =>
    providers.models[id] || (id === "anthropic" && keys?.anthropic ? DEFAULT_CLAUDE_MODEL : "");
  const isSetUp = (id: ConfigurableProvider) => {
    if (id === "compatible") return providers.compatibleBaseUrl !== "";
    return isLocalProvider(id) ? Array.isArray(lists[id]) : !!keys?.[id];
  };

  const load = useCallback(
    (id: ConfigurableProvider) => {
      const address = {
        ollama: providers.ollamaBaseUrl,
        lmstudio: providers.lmstudioBaseUrl,
        compatible: providers.compatibleBaseUrl,
      }[id as string];
      // An app on this computer can be opened or closed at any moment, so it is asked every time.
      fetchModels(id, address, address !== undefined).then(
        (models) => setLists((all) => ({ ...all, [id]: models })),
        (error: unknown) => {
          const problem = error instanceof ModelListError ? error.code : "provider_error";
          setLists((all) => ({ ...all, [id]: { problem } }));
        },
      );
    },
    [providers.ollamaBaseUrl, providers.lmstudioBaseUrl, providers.compatibleBaseUrl],
  );

  /** Apps on this computer are always asked: what is installed there needs no setup here. */
  const loadAll = () => {
    for (const id of PROVIDER_CHOICES) if (isLocalProvider(id) || isSetUp(id)) load(id);
  };

  /** Why a model can't be used right now, in words that say what to do about it. */
  const problemWith = (id: ConfigurableProvider, model?: string): string | undefined => {
    const provider = providerLabel(id);
    const list = lists[id];
    if (!isLocalProvider(id) && id !== "compatible" && !keys?.[id])
      return t("models.needsKey", { provider });
    if (!list) return undefined;
    if (Array.isArray(list)) {
      const installed = !model || list.some((listed) => isSameModel(listed.id, model));
      return isLocalProvider(id) && !installed ? t("models.notInstalled", { provider }) : undefined;
    }
    if (list.problem === "provider_key_rejected") return t("models.keyRejected", { provider });
    if (list.problem !== "provider_unreachable") return undefined;
    if (id === "compatible") return t("models.serverDown");
    return t(isLocalProvider(id) ? "models.appClosed" : "models.offline", { provider });
  };

  const choose = (id: ConfigurableProvider, model: ListedModel) =>
    updateSettings((settings) => ({
      ...settings,
      // A level the new model doesn't have would only be refused.
      thinking: effortLevels(model).includes(settings.thinking) ? settings.thinking : "auto",
      providers: {
        ...settings.providers,
        default: id,
        models: { ...settings.providers.models, [id]: model.id },
      },
    }));

  const modelItem = (id: ConfigurableProvider, model: ListedModel): MshDropdownItem => {
    const warning = problemWith(id, model.id);
    return {
      key: `${id} ${model.id}`,
      label: model.name ?? model.id,
      active: id === current && isSameModel(model.id, savedModel(id)),
      onClick: () => choose(id, model),
      ...(warning ? { warning, disabled: true } : {}),
    };
  };
  const withLogo = (id: ConfigurableProvider, item: MshDropdownItem): MshDropdownItem => ({
    ...item,
    icon: <ProviderLogo id={id} size={18} />,
  });

  /** What is known about the saved model of a provider, or just its name. */
  const savedEntry = (id: ConfigurableProvider): ListedModel | undefined => {
    const saved = savedModel(id);
    const list = lists[id];
    const listed = Array.isArray(list) && list.find((model) => isSameModel(model.id, saved));
    return listed || (saved ? { id: saved } : undefined);
  };

  /** The best known models of the provider in use. */
  const topItems = (): MshDropdownItem[] => {
    if (!current) return [];
    const list = lists[current];
    const saved = savedEntry(current);
    const top = Array.isArray(list) ? topModels(current, list, savedModel(current)) : [];
    // A model typed by hand may be missing from the provider's list.
    const models = saved && !top.includes(saved) ? [saved, ...top.slice(0, 3)] : top;
    const items = models.map((model) => modelItem(current, model));
    return list
      ? items
      : [...items, { key: "loading", label: t("models.loading"), disabled: true }];
  };

  /** Models from elsewhere: the last one used per provider, and what is installed here. */
  const otherItems = (): MshDropdownItem[] =>
    PROVIDER_CHOICES.filter((id) => id !== current).flatMap((id) => {
      const list = lists[id];
      const saved = savedEntry(id);
      const installed = isLocalProvider(id) && Array.isArray(list) ? list : [];
      const models = saved ? [saved, ...installed.filter((model) => model !== saved)] : installed;
      return models.slice(0, MAX_LOCAL).map((model) => withLogo(id, modelItem(id, model)));
    });

  /** Every model of one provider. */
  const allItems = (id: ConfigurableProvider): MshDropdownItem[] => {
    const list = lists[id];
    const note = (key: string) => ({ key: `${id} ${key}`, label: t(key), disabled: true });
    if (!list) return [note("models.loading")];
    if (Array.isArray(list))
      return list.length ? list.map((model) => modelItem(id, model)) : [note("models.none")];
    const warning = problemWith(id);
    return [
      warning
        ? { key: `${id} problem`, label: providerLabel(id), warning, disabled: true }
        : note("models.failed"),
    ];
  };

  /** Every model of every provider that is set up, the one in use first. */
  const moreItems = (): MshDropdownItem[] =>
    PROVIDER_CHOICES.filter((id) => id === current || isSetUp(id))
      .sort((a, b) => Number(b === current) - Number(a === current))
      .flatMap((id, index) => [
        ...(index ? [{ key: `${id} line`, separator: true }] : []),
        ...allItems(id).map((item) => withLogo(id, item)),
      ]);

  return {
    load,
    loadAll,
    topItems,
    otherItems,
    allItems,
    moreItems,
    /** The model in use, or undefined in the demo. */
    currentModel: current ? savedEntry(current) : undefined,
  };
}
