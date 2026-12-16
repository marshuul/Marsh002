import { type Settings, settingsSchema } from "@marsh002/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { formatTokens, formatUsageLine } from "../lib/format";

interface Props {
  open: boolean;
  onClose: () => void;
}

const field =
  "w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 focus:border-[var(--accent)] dark:border-zinc-700";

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
  const [apiKey, setApiKey] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (query.data) setDraft(query.data.settings);
  }, [query.data]);

  const save = useMutation({
    mutationFn: async () => {
      if (!draft) return;
      const parsed = settingsSchema.safeParse(draft);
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
        className="max-h-full w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl dark:bg-zinc-900"
      >
        <h2 className="mb-4 text-lg font-semibold">Settings</h2>
        <div className="space-y-4 text-sm">
          <label className="block space-y-1">
            <span>Assistant name</span>
            <input
              className={field}
              value={draft.assistant.name}
              onChange={(e) =>
                patch((s) => ({ ...s, assistant: { ...s.assistant, name: e.target.value } }))
              }
            />
          </label>
          <label className="block space-y-1">
            <span>System prompt</span>
            <textarea
              className={field}
              rows={4}
              value={draft.assistant.systemPrompt}
              onChange={(e) =>
                patch((s) => ({
                  ...s,
                  assistant: { ...s.assistant, systemPrompt: e.target.value },
                }))
              }
            />
          </label>
          <label className="block space-y-1">
            <span>Provider</span>
            <select
              className={field}
              value={draft.provider.kind}
              onChange={(e) =>
                patch((s) => ({
                  ...s,
                  provider: { ...s.provider, kind: e.target.value as Settings["provider"]["kind"] },
                }))
              }
            >
              <option value="echo">Echo (offline demo, no key)</option>
              <option value="openai-compatible">
                OpenAI-compatible (OpenAI, Ollama, OpenRouter, xAI…)
              </option>
              <option value="anthropic">Anthropic</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span>Base URL (optional)</span>
            <input
              className={field}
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
          </label>
          <label className="block space-y-1">
            <span>Model</span>
            <input
              className={field}
              value={draft.provider.model}
              onChange={(e) =>
                patch((s) => ({ ...s, provider: { ...s.provider, model: e.target.value } }))
              }
            />
          </label>
          <label className="block space-y-1">
            <span>
              API key{" "}
              {query.data?.apiKeyConfigured
                ? "(saved: enter a new one to replace it)"
                : "(not set)"}
            </span>
            <input
              className={field}
              type="password"
              autoComplete="off"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Stored on this machine, never sent to the browser again"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span>Theme</span>
              <select
                className={field}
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
            </label>
            <label className="block space-y-1">
              <span>Accent color</span>
              <input
                className={`${field} h-10 p-1`}
                type="color"
                value={draft.theme.accent}
                onChange={(e) =>
                  patch((s) => ({ ...s, theme: { ...s.theme, accent: e.target.value } }))
                }
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span>Requests per minute</span>
            <input
              className={field}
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
          </label>
          <label className="block space-y-1">
            <span>Monthly token budget (empty = unlimited)</span>
            <input
              className={field}
              type="number"
              min={1}
              placeholder="e.g. 1000000"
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
          </label>
          <fieldset className="space-y-1">
            <legend>Price for “{draft.provider.model}” (USD per million tokens, optional)</legend>
            <div className="grid grid-cols-2 gap-3">
              {(["inputPerMTok", "outputPerMTok"] as const).map((key) => (
                <input
                  key={key}
                  className={field}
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
                      const next = { ...current, [key]: Math.max(0, Number(e.target.value) || 0) };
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
            <p className="rounded-lg bg-zinc-100 px-3 py-2 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              This month: {formatUsageLine(usage.data)}. All time:{" "}
              {formatTokens(usage.data.allTime.inputTokens)} in ·{" "}
              {formatTokens(usage.data.allTime.outputTokens)} out.
            </p>
          )}
          {error && (
            <p role="alert" className="text-red-500">
              {error}
            </p>
          )}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => save.mutate()}
            disabled={save.isPending}
            className="rounded-lg bg-[var(--accent)] px-4 py-2 font-medium text-white disabled:opacity-50"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
