import { COMPATIBLE_PROVIDERS } from "@marsh002/core";
import { useState } from "react";
import { BottomIcon } from "../../../assets/icons";
import ProviderLogo from "../../../components/logo/ProviderLogo";
import { candyBarState } from "../../../components/ui/candyBar/candyBarState";
import { MshDropdown } from "../../../components/ui/MshDropdown";
import { useAuth } from "../../../contexts/AuthContext";
import { useModelItems } from "../../../hooks/useModelItems";
import { useTranslation } from "../../../lib/i18n";
import { type ConfigurableProvider, PROVIDER_CHOICES, PROVIDERS } from "../../../lib/providers";
import { buttonClassName, inputClassName, LabeledInput } from "../fields";
import SettingsPageLayout from "../SettingsPageLayout";

/** Shown until a provider has been chosen: it is free and needs no account. */
const FIRST_CHOICE: ConfigurableProvider = "ollama";

/** Providers whose address can be changed, and the setting that holds it. */
const ADDRESS_SETTINGS = {
  ollama: "ollamaBaseUrl",
  lmstudio: "lmstudioBaseUrl",
  compatible: "compatibleBaseUrl",
} as const;

function AddressField({ provider }: { provider: keyof typeof ADDRESS_SETTINGS }) {
  const { settings, updateSettings } = useAuth();
  const setting = ADDRESS_SETTINGS[provider];
  // A half-typed address stays here until it is valid.
  const [draft, setDraft] = useState(settings.providers[setting]);
  return (
    <LabeledInput
      label="Base URL"
      type="url"
      required={provider === "compatible"}
      spellCheck={false}
      placeholder={
        provider === "compatible"
          ? "https://example.com/v1"
          : COMPATIBLE_PROVIDERS[provider].baseUrl
      }
      value={draft}
      onChange={(event) => {
        setDraft(event.target.value);
        const next = event.target.value.trim();
        if (next === "" || (/^https?:\/\/[^\s/]/i.test(next) && URL.canParse(next)))
          updateSettings((current) => ({
            ...current,
            providers: { ...current.providers, [setting]: next, default: provider },
          }));
      }}
    />
  );
}

function KeyField({ provider, required }: { provider: ConfigurableProvider; required: boolean }) {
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
      <p className="text-[14px] font-[500] text-[var(--text)]">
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
        required={required}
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
  const { t } = useTranslation();
  const { settings, updateSettings } = useAuth();
  const { load, itemsFor } = useModelItems();
  const { providers } = settings;
  const selected = providers.default === "echo" ? FIRST_CHOICE : providers.default;
  const { label, description, modelPlaceholder, modelOptional, key } = PROVIDERS[selected];

  const choose = (id: ConfigurableProvider) =>
    updateSettings((current) => ({
      ...current,
      providers: { ...current.providers, default: id },
    }));

  return (
    <SettingsPageLayout title="Providers">
      <div className="flex flex-col gap-[10px]">
        <MshDropdown
          title="Provider"
          background="solid"
          triggerClassName="w-full"
          items={PROVIDER_CHOICES.map((id) => ({
            key: id,
            label: PROVIDERS[id].label,
            icon: <ProviderLogo id={id} />,
            active: id === selected,
            onClick: () => choose(id),
          }))}
          trigger={(isOpen) => (
            <button
              type="button"
              aria-label={`Provider: ${label}`}
              className={`${inputClassName} !h-[46px] flex items-center gap-[10px]`}
            >
              <ProviderLogo id={selected} />
              <span className="flex-1 text-start">{label}</span>
              <BottomIcon
                color="var(--text)"
                width={22}
                height={22}
                className={`transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
              />
            </button>
          )}
        />

        <div
          key={selected}
          className="flex flex-col gap-[14px] bg-[var(--solid)] border border-[var(--border)] rounded-[24px] p-[14px]"
        >
          <div>
            <h3 className="text-[16px] font-[500] leading-[20px] text-[var(--black)]">{label}</h3>
            <p className="text-[14px] font-[500] leading-[20px] text-[var(--text)]">
              {description}
            </p>
          </div>
          {selected in ADDRESS_SETTINGS && (
            <AddressField provider={selected as keyof typeof ADDRESS_SETTINGS} />
          )}
          <div className="flex items-end gap-[8px]">
            <LabeledInput
              label="Model"
              required={!modelOptional}
              spellCheck={false}
              maxLength={200}
              placeholder={modelPlaceholder}
              value={providers.models[selected]}
              onChange={(event) =>
                updateSettings((current) => ({
                  ...current,
                  providers: {
                    ...current.providers,
                    default: selected,
                    models: { ...current.providers.models, [selected]: event.target.value },
                  },
                }))
              }
            />
            <MshDropdown
              title={t("models.title")}
              align="end"
              searchable
              maxHeight={380}
              onOpenChange={(open) => open && load(selected)}
              items={itemsFor(selected)}
              trigger={
                <button
                  type="button"
                  aria-label={t("models.browse")}
                  className={`${buttonClassName} flex items-center gap-[6px]`}
                >
                  {t("models.browse")}
                </button>
              }
            />
          </div>
          {key !== "none" && <KeyField provider={selected} required={key === "required"} />}
        </div>
      </div>
    </SettingsPageLayout>
  );
}
