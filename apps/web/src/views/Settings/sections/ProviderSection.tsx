import { useState } from "react";
import { candyBarState } from "../../../components/ui/candyBar/candyBarState";
import { useAuth } from "../../../contexts/AuthContext";
import { PROVIDER_LABELS } from "../../../lib/providers";
import type { ProviderId } from "../../../types/agent";
import { buttonClassName, Card, LabeledInput } from "../fields";
import SettingsPageLayout from "../SettingsPageLayout";

type ConfigurableProvider = Exclude<ProviderId, "echo">;

const PROVIDERS: { id: ConfigurableProvider; hint: string; modelPlaceholder: string }[] = [
  {
    id: "anthropic",
    hint: "Claude models. Create a key at console.anthropic.com.",
    modelPlaceholder: "Leave empty for the default",
  },
  {
    id: "openai",
    hint: "OpenAI models through the Responses API. Create a key at platform.openai.com.",
    modelPlaceholder: "Model id (required)",
  },
  {
    id: "xai",
    hint: "Grok models. Create a key at console.x.ai.",
    modelPlaceholder: "Model id (required)",
  },
  {
    id: "compatible",
    hint: "Any server with an OpenAI-style chat endpoint, such as Ollama or LM Studio. The key is optional.",
    modelPlaceholder: "Model id (required)",
  },
];

const IDS: ProviderId[] = ["echo", ...PROVIDERS.map((provider) => provider.id)];

function KeyField({ provider }: { provider: ConfigurableProvider }) {
  const { keys, setApiKey } = useAuth();
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const source = keys?.[provider] ?? null;

  const save = async (value: string | null) => {
    setSaving(true);
    try {
      await setApiKey(provider, value);
      setDraft("");
      candyBarState.show({
        message: value === null ? "API key removed." : "API key saved on this computer.",
      });
    } catch {
      candyBarState.show({ message: "Couldn't save the API key. Please try again." });
    } finally {
      setSaving(false);
    }
  };

  if (source === "environment") {
    return (
      <p className="text-[13px] text-[var(--gray)]">
        The API key is set by an environment variable.
      </p>
    );
  }
  return (
    <form
      className="flex items-end gap-[8px]"
      onSubmit={(event) => {
        event.preventDefault();
        if (draft.trim()) void save(draft.trim());
      }}
    >
      <LabeledInput
        label="API key"
        type="password"
        autoComplete="off"
        spellCheck={false}
        maxLength={500}
        placeholder={source === "file" ? "Saved. Paste a new key to replace it" : "Paste your key"}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <button type="submit" disabled={saving || !draft.trim()} className={buttonClassName}>
        Save
      </button>
      {source === "file" && (
        <button
          type="button"
          disabled={saving}
          onClick={() => void save(null)}
          className={buttonClassName}
        >
          Remove
        </button>
      )}
    </form>
  );
}

export default function ProviderSection() {
  const { settings, updateSettings } = useAuth();
  const { providers } = settings;
  const [baseUrl, setBaseUrl] = useState(providers.compatibleBaseUrl);

  return (
    <SettingsPageLayout title="Providers">
      <div className="flex flex-col gap-[10px]">
        <Card
          title="Default provider"
          hint="Used for every new message unless you pick another one above the chat."
        >
          <div className="flex flex-wrap gap-[8px]">
            {IDS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={providers.default === id}
                onClick={() =>
                  updateSettings((current) => ({
                    ...current,
                    providers: { ...current.providers, default: id },
                  }))
                }
                className={`outline-none h-[36px] px-[14px] rounded-[12px] border-2 text-[15px] font-[500] text-[var(--black)] transition-colors ${
                  providers.default === id
                    ? "border-[var(--transparency)] bg-[var(--transparency)]"
                    : "border-[var(--focus)] bg-[var(--white)] hover:bg-[var(--shiny)]"
                }`}
              >
                {PROVIDER_LABELS[id]}
              </button>
            ))}
          </div>
        </Card>
        {PROVIDERS.map(({ id, hint, modelPlaceholder }) => (
          <Card key={id} title="Provider" value={PROVIDER_LABELS[id]} hint={hint}>
            {id === "compatible" && (
              <LabeledInput
                label="Base URL"
                type="url"
                placeholder="http://localhost:11434/v1"
                value={baseUrl}
                onChange={(event) => {
                  setBaseUrl(event.target.value);
                  const next = event.target.value.trim();
                  if (next === "" || (/^https?:\/\/[^\s/]/i.test(next) && URL.canParse(next))) {
                    updateSettings((current) => ({
                      ...current,
                      providers: { ...current.providers, compatibleBaseUrl: next },
                    }));
                  }
                }}
              />
            )}
            <LabeledInput
              label="Model"
              spellCheck={false}
              maxLength={200}
              placeholder={modelPlaceholder}
              value={providers.models[id]}
              onChange={(event) =>
                updateSettings((current) => ({
                  ...current,
                  providers: {
                    ...current.providers,
                    models: { ...current.providers.models, [id]: event.target.value },
                  },
                }))
              }
            />
            <KeyField provider={id} />
          </Card>
        ))}
      </div>
    </SettingsPageLayout>
  );
}
