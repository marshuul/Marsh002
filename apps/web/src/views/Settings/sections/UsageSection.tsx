import type { ModelPrice } from "@marsh002/core";
import { useEffect, useState } from "react";
import { InfoIcon } from "../../../assets/icons";
import { useAuth } from "../../../contexts/AuthContext";
import { providerLabel } from "../../../lib/providers";
import { type AgentSessionPolicy, fetchSessionPolicy } from "../../../services/agent";
import { Card, LabeledInput } from "../fields";
import SettingsPageLayout from "../SettingsPageLayout";

const usd = (value: number) =>
  value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: value < 1 ? 4 : 2,
  });

/** Keeps half-typed numbers local; `onCommit` only sees valid values (null for an empty field). */
function NumberField({
  label,
  value,
  onCommit,
  placeholder,
}: {
  label: string;
  value: number | null;
  onCommit: (value: number | null) => void;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState(value === null ? "" : String(value));
  return (
    <LabeledInput
      label={label}
      inputMode="decimal"
      placeholder={placeholder}
      value={draft}
      onChange={(event) => {
        setDraft(event.target.value);
        const text = event.target.value.trim();
        if (text === "") onCommit(null);
        else if (Number.isFinite(Number(text)) && Number(text) >= 0) onCommit(Number(text));
      }}
    />
  );
}

export default function UsageSection() {
  const { settings, updateSettings, settingsVersion } = useAuth();
  const [policy, setPolicy] = useState<AgentSessionPolicy | null>(null);
  useEffect(() => {
    let active = true;
    fetchSessionPolicy().then(
      (next) => {
        if (active) setPolicy(next);
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [settingsVersion]);

  const usage = policy?.usage;
  const model = policy?.defaultModel;
  const price = model ? settings.pricing[model] : undefined;
  const setPrice = (patch: Partial<Record<keyof ModelPrice, number | null>>) => {
    if (!model) return;
    updateSettings((current) => {
      const merged = { ...current.pricing[model], ...patch };
      const pricing = { ...current.pricing };
      if (merged.inputPerMTok == null && merged.outputPerMTok == null) delete pricing[model];
      else
        pricing[model] = {
          inputPerMTok: merged.inputPerMTok ?? 0,
          outputPerMTok: merged.outputPerMTok ?? 0,
          ...(merged.cachedInputPerMTok == null
            ? {}
            : { cachedInputPerMTok: merged.cachedInputPerMTok }),
        };
      return { ...current, pricing };
    });
  };

  return (
    <SettingsPageLayout title="Usage">
      <div className="flex flex-col gap-[10px]">
        <Card
          title="Spent this period"
          value={
            usage
              ? `${usd(usage.spentUsd)}${usage.limitUsd === null ? "" : ` of ${usd(usage.limitUsd)}`}`
              : "…"
          }
          hintClassName="mt-[6px] flex items-start gap-[6px]"
          hint={
            <>
              <InfoIcon width={18} height={18} color="var(--text)" className="shrink-0 mt-[1px]" />
              <span>
                {usage?.limitUsd != null
                  ? `Resets on ${new Date(usage.resetsAt).toLocaleDateString()}.`
                  : "Calculated from the tokens each provider reports and the prices below. Your provider's bill is the final word."}
              </span>
            </>
          }
        >
          {usage && usage.limitUsd !== null && (
            <div className="h-[8px] rounded-full bg-[var(--secondary-hover)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--color)] transition-[width] duration-300"
                style={{ width: `${usage.usedBasisPoints / 100}%` }}
              />
            </div>
          )}
        </Card>
        <Card
          title="Limits"
          hint="A reply only starts when its worst-case cost still fits in the spending limit."
        >
          <div className="flex flex-wrap items-end gap-[10px]">
            <NumberField
              label="Spending limit per month (USD)"
              placeholder="No limit"
              value={settings.limits.monthlyBudgetUsd}
              onCommit={(value) =>
                updateSettings((current) => ({
                  ...current,
                  limits: {
                    ...current.limits,
                    monthlyBudgetUsd:
                      value === null || value < 0.01 ? null : Math.min(value, 8_000),
                  },
                }))
              }
            />
            <NumberField
              label="Messages per minute"
              value={settings.limits.requestsPerMinute}
              onCommit={(value) => {
                if (value !== null && value >= 1)
                  updateSettings((current) => ({
                    ...current,
                    limits: {
                      ...current.limits,
                      requestsPerMinute: Math.min(Math.floor(value), 1_000),
                    },
                  }));
              }}
            />
            <NumberField
              label="Messages per hour"
              value={settings.limits.requestsPerHour}
              onCommit={(value) => {
                if (value !== null && value >= 1)
                  updateSettings((current) => ({
                    ...current,
                    limits: {
                      ...current.limits,
                      requestsPerHour: Math.min(Math.floor(value), 10_000),
                    },
                  }));
              }}
            />
          </div>
        </Card>
        {policy && model && policy.defaultProvider !== "echo" && (
          <Card
            key={model}
            title="Price"
            value={model}
            hintClassName="mt-[20px]"
            hint={`USD per million tokens for your ${providerLabel(policy.defaultProvider)} model. ${policy.priceKnown ? "" : "Without a price, costs can't be tracked and a spending limit blocks this model."}`}
          >
            <div className="flex flex-wrap items-end gap-[10px]">
              <NumberField
                label="Input"
                placeholder={policy.price ? String(policy.price.inputPerMTok) : "0"}
                value={price?.inputPerMTok ?? null}
                onCommit={(value) => setPrice({ inputPerMTok: value })}
              />
              <NumberField
                label="Cached input"
                placeholder="Same as input"
                value={price?.cachedInputPerMTok ?? null}
                onCommit={(value) => setPrice({ cachedInputPerMTok: value })}
              />
              <NumberField
                label="Output"
                placeholder={policy.price ? String(policy.price.outputPerMTok) : "0"}
                value={price?.outputPerMTok ?? null}
                onCommit={(value) => setPrice({ outputPerMTok: value })}
              />
            </div>
          </Card>
        )}
      </div>
    </SettingsPageLayout>
  );
}
