import { type Settings, settingsSchema } from "@marsh002/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { api } from "../lib/api";
import { formatTokens, formatUsageLine } from "../lib/format";
import { inputClass, primaryButton, secondaryButton } from "./ui";

interface Props {
  open: boolean;
  onClose: () => void;
}

function Field({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the wrapped control is passed in as children
    <label className="block space-y-1.5">
      <span className="text-[13px] font-semibold text-[var(--gray)]">{label}</span>
      {children}
    </label>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="text-[15px] font-bold text-[var(--primary)]">{title}</h3>
      {children}
    </section>
  );
}

export function SettingsDialog({ open, onClose }: Props) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["settings"],
    queryFn: async () => (await api.settings.$get()).json(),
  });
  const usage = useQuery({
    queryKey: ["usage"],
    queryFn: async () => (await api.usage.$get()).json(),
  });
  const [draft, setDraft] = useState<Settings | null>(null);
  const [suggestionsText, setSuggestionsText] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (query.data) {
      setDraft(query.data.settings);
      setSuggestionsText(query.data.settings.assistant.suggestions.join("\n"));
    }
  }, [query.data]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const save = useMutation({
    mutationFn: async () => {
      if (!draft) return;
      const suggestions = suggestionsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      const parsed = settingsSchema.safeParse({
        ...draft,
        assistant: { ...draft.assistant, suggestions },
      });
      if (!parsed.success) throw new Error("Some settings are invalid.");
      await api.settings.$put({ json: parsed.data });
      if (apiKey.trim()) await api.settings["api-key"].$put({ json: { apiKey: apiKey.trim() } });
    },
    onSuccess: async () => {
      setApiKey("");
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["settings"] });
      onClose();
    },
    onError: (e: Error) => setError(e.message),
  });

  if (!open || !draft) return null;

  const patch = (fn: (s: Settings) => Settings) => setDraft((d) => (d ? fn(d) : d));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        className="animate-fade-up flex max-h-full w-full max-w-[560px] flex-col rounded-[22px] border border-[var(--border)] bg-[var(--solid)] shadow-2xl"
      >
        <div className="flex-1 space-y-7 overflow-y-auto p-6">
          <h2 className="text-[20px] font-bold text-[var(--primary)]">Settings</h2>

          <Section title="Assistant">
            <Field label="Name">
              <input
                className={inputClass}
                value={draft.assistant.name}
                onChange={(e) =>
                  patch((s) => ({ ...s, assistant: { ...s.assistant, name: e.target.value } }))
                }
              />
            </Field>
            <Field label="System prompt">
              <textarea
                className={inputClass}
                rows={4}
                value={draft.assistant.systemPrompt}
                onChange={(e) =>
                  patch((s) => ({
                    ...s,
                    assistant: { ...s.assistant, systemPrompt: e.target.value },
                  }))
                }
              />
            </Field>
            <Field label="Suggestion chips (one per line, up to 8)">
              <textarea
                className={inputClass}
                rows={4}
                value={suggestionsText}
                onChange={(e) => setSuggestionsText(e.target.value)}
              />
            </Field>
          </Section>

          <Section title="Model">
            <Field label="Provider">
              <select
                className={inputClass}
                value={draft.provider.kind}
                onChange={(e) =>
                  patch((s) => ({
                    ...s,
                    provider: {
                      ...s.provider,
                      kind: e.target.value as Settings["provider"]["kind"],
                    },
                  }))
                }
              >
                <option value="echo">Echo (offline demo, no key)</option>
                <option value="openai-compatible">
                  OpenAI-compatible (OpenAI, Ollama, OpenRouter, xAI…)
                </option>
                <option value="anthropic">Anthropic</option>
              </select>
            </Field>
            <Field label="Base URL (optional)">
              <input
                className={inputClass}
                placeholder="https://api.openai.com/v1"
                value={draft.provider.baseUrl ?? ""}
                onChange={(e) =>
                  patch((s) => {
                    const { baseUrl: _drop, ...rest } = s.provider;
                    return {
                      ...s,
                      provider: e.target.value ? { ...rest, baseUrl: e.target.value } : rest,
                    };
                  })
                }
              />
            </Field>
            <Field label="Model">
              <input
                className={inputClass}
                value={draft.provider.model}
                onChange={(e) =>
                  patch((s) => ({ ...s, provider: { ...s.provider, model: e.target.value } }))
                }
              />
            </Field>
            <Field
              label={`API key ${query.data?.apiKeyConfigured ? "(saved: enter a new one to replace it)" : "(not set)"}`}
            >
              <input
                className={inputClass}
                type="password"
                autoComplete="off"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Stored on this machine, never sent to the browser again"
              />
            </Field>
          </Section>

          <Section title="Appearance">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Theme">
                <select
                  className={inputClass}
                  value={draft.theme.mode}
                  onChange={(e) =>
                    patch((s) => ({
                      ...s,
                      theme: { ...s.theme, mode: e.target.value as Settings["theme"]["mode"] },
                    }))
                  }
                >
                  <option value="system">System</option>
                  <option value="dark">Dark</option>
                  <option value="light">Light</option>
                </select>
              </Field>
              <Field label="Accent color">
                <div className="flex gap-2">
                  <input
                    className={`${inputClass} h-[40px] p-1`}
                    type="color"
                    value={draft.theme.accent ?? "#dcd7ba"}
                    onChange={(e) =>
                      patch((s) => ({ ...s, theme: { ...s.theme, accent: e.target.value } }))
                    }
                  />
                  {draft.theme.accent && (
                    <button
                      type="button"
                      className={`${secondaryButton} h-[40px]`}
                      onClick={() =>
                        patch((s) => {
                          const { accent: _drop, ...rest } = s.theme;
                          return { ...s, theme: rest };
                        })
                      }
                    >
                      Reset
                    </button>
                  )}
                </div>
              </Field>
            </div>
          </Section>

          <Section title="Limits and usage">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Requests per minute">
                <input
                  className={inputClass}
                  type="number"
                  min={1}
                  value={draft.limits.requestsPerMinute}
                  onChange={(e) =>
                    patch((s) => ({
                      ...s,
                      limits: { ...s.limits, requestsPerMinute: Number(e.target.value) || 1 },
                    }))
                  }
                />
              </Field>
              <Field label="Monthly token budget">
                <input
                  className={inputClass}
                  type="number"
                  min={1}
                  placeholder="Unlimited"
                  value={draft.limits.monthlyTokenLimit ?? ""}
                  onChange={(e) =>
                    patch((s) => ({
                      ...s,
                      limits: {
                        ...s.limits,
                        monthlyTokenLimit: e.target.value
                          ? Math.max(1, Math.floor(Number(e.target.value)))
                          : null,
                      },
                    }))
                  }
                />
              </Field>
            </div>
            <fieldset className="space-y-1.5">
              <legend className="text-[13px] font-semibold text-[var(--gray)]">
                Price for “{draft.provider.model}” (USD per million tokens, optional)
              </legend>
              <div className="grid grid-cols-2 gap-3">
                {(["inputPerMTok", "outputPerMTok"] as const).map((key) => (
                  <input
                    key={key}
                    className={inputClass}
                    type="number"
                    min={0}
                    step="any"
                    aria-label={key === "inputPerMTok" ? "Input price" : "Output price"}
                    placeholder={key === "inputPerMTok" ? "Input" : "Output"}
                    value={draft.pricing[draft.provider.model]?.[key] ?? ""}
                    onChange={(e) =>
                      patch((s) => {
                        const model = s.provider.model;
                        const current = s.pricing[model] ?? { inputPerMTok: 0, outputPerMTok: 0 };
                        const next = {
                          ...current,
                          [key]: Math.max(0, Number(e.target.value) || 0),
                        };
                        const { [model]: _removed, ...rest } = s.pricing;
                        const empty = next.inputPerMTok === 0 && next.outputPerMTok === 0;
                        return { ...s, pricing: empty ? rest : { ...rest, [model]: next } };
                      })
                    }
                  />
                ))}
              </div>
            </fieldset>
            {usage.data && (
              <p className="rounded-[12px] bg-[var(--hover)] px-3 py-2 text-[13px] font-medium text-[var(--gray)]">
                This month: {formatUsageLine(usage.data)}. All time:{" "}
                {formatTokens(usage.data.allTime.inputTokens)} in ·{" "}
                {formatTokens(usage.data.allTime.outputTokens)} out.
              </p>
            )}
          </Section>

          {error && (
            <p role="alert" className="text-[14px] font-medium text-[var(--error-text)]">
              {error}
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-[var(--border)] p-4">
          <button type="button" onClick={onClose} className={secondaryButton}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => save.mutate()}
            disabled={save.isPending}
            className={primaryButton}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
