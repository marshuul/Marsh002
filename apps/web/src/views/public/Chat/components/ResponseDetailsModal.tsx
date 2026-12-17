import { createPortal } from "react-dom";
import { MshModal } from "../../../../components/ui/MshModal";
import { useTranslation } from "../../../../lib/i18n";
import type { ResponseDebugMeta } from "../../../../types/agent";

interface ResponseDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  meta: ResponseDebugMeta | undefined;
}

/** Chars-to-tokens is a rough ~4-chars-per-token estimate — only the totals above (from Anthropic's own usage accounting) are exact. */
function estimateTokens(chars: number): number {
  return Math.round(chars / 4);
}

function fmt(n: number): string {
  return n.toLocaleString("en-US");
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

function Fact({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return (
    <div
      className={`rounded-[12px] border border-[var(--focus)] bg-[var(--hover)] px-[12px] py-[10px] ${wide ? "col-span-2" : ""}`}
    >
      <p className="text-[11px] text-[var(--gray)]">{label}</p>
      <p className="text-[13px] font-[600] text-[var(--black)]">{value}</p>
    </div>
  );
}

export default function ResponseDetailsModal({ isOpen, onClose, meta }: ResponseDetailsModalProps) {
  const { t } = useTranslation();

  if (typeof document === "undefined") return null;

  const totalInputChars = meta
    ? meta.historyChars + meta.contextBlocks.reduce((sum, b) => sum + b.chars, 0)
    : 0;

  return createPortal(
    <MshModal
      isOpen={isOpen}
      onClose={onClose}
      title={t("agent.responseDetailsTitle", "Response Details")}
      maxWidth="max-w-[560px]"
    >
      {!meta ? (
        <p className="text-[13px] text-[var(--gray)] leading-[1.5]">
          {t(
            "agent.responseDetailsUnavailable",
            "No details available for this response — either it was sent before this feature existed, or it never fully completed (interrupted or errored).",
          )}
        </p>
      ) : (
        <div className="flex flex-col gap-[18px]">
          <div className="flex flex-col gap-[8px]">
            <span className="text-[11px] font-[700] uppercase tracking-wide text-[var(--gray)]">
              {t("agent.responseDetailsTotals", "Real token usage (from the API, exact)")}
            </span>
            <div className="grid grid-cols-2 gap-[8px]">
              <div className="rounded-[12px] border border-[var(--focus)] bg-[var(--hover)] px-[12px] py-[10px]">
                <p className="text-[11px] text-[var(--gray)]">
                  {t("agent.responseDetailsModel", "Model")}
                </p>
                <p className="text-[13px] font-[600] text-[var(--black)]">{meta.model}</p>
              </div>
              <div className="rounded-[12px] border border-[var(--focus)] bg-[var(--hover)] px-[12px] py-[10px]">
                <p className="text-[11px] text-[var(--gray)]">
                  {t("agent.responseDetailsTotal", "Total")}
                </p>
                <p className="text-[13px] font-[600] text-[var(--black)]">
                  {fmt(meta.promptTokens + meta.completionTokens)}{" "}
                  {t("agent.responseDetailsTokens", "tokens")}
                </p>
              </div>
              <div className="rounded-[12px] border border-[var(--focus)] bg-[var(--hover)] px-[12px] py-[10px]">
                <p className="text-[11px] text-[var(--gray)]">
                  {t("agent.responseDetailsInput", "Input (prompt)")}
                </p>
                <p className="text-[13px] font-[600] text-[var(--black)]">
                  {fmt(meta.promptTokens)}
                </p>
              </div>
              <div className="rounded-[12px] border border-[var(--focus)] bg-[var(--hover)] px-[12px] py-[10px]">
                <p className="text-[11px] text-[var(--gray)]">
                  {t("agent.responseDetailsOutput", "Output (reply)")}
                </p>
                <p className="text-[13px] font-[600] text-[var(--black)]">
                  {fmt(meta.completionTokens)}
                </p>
              </div>
              {meta.firstTokenMs !== undefined && (
                <Fact label={t("agent.responseDetailsFirst")} value={seconds(meta.firstTokenMs)} />
              )}
              {meta.totalMs !== undefined && (
                <Fact label={t("agent.responseDetailsTime")} value={seconds(meta.totalMs)} />
              )}
              {!!meta.reasoningTokens && (
                <Fact
                  wide
                  label={t("agent.responseDetailsThinking")}
                  value={`${fmt(meta.reasoningTokens)} ${t("agent.responseDetailsTokens", "tokens")}`}
                />
              )}
              {meta.cachedTokens > 0 && (
                <div className="rounded-[12px] border border-[var(--focus)] bg-[var(--hover)] px-[12px] py-[10px] col-span-2">
                  <p className="text-[11px] text-[var(--gray)]">
                    {t("agent.responseDetailsCached", "Cached (discounted)")}
                  </p>
                  <p className="text-[13px] font-[600] text-[var(--black)]">
                    {fmt(meta.cachedTokens)}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-[8px]">
            <span className="text-[11px] font-[700] uppercase tracking-wide text-[var(--gray)]">
              {t("agent.responseDetailsInjected", "Exactly what was injected this turn")}
            </span>
            <div className="flex flex-col gap-[6px]">
              {meta.contextBlocks.map((b, i) => (
                <div
                  key={`${b.id}-${i}`}
                  className="flex items-center justify-between gap-[10px] rounded-[10px] border border-[var(--focus)] px-[12px] py-[8px]"
                >
                  <span className="text-[13px] font-[500] text-[var(--black)]">
                    {b.id === "persona"
                      ? t("agent.responseContextPersona")
                      : b.id === "tools"
                        ? t("agent.responseContextTools")
                        : b.label}
                  </span>
                  <span className="text-[12px] text-[var(--gray)] whitespace-nowrap tabular-nums">
                    {fmt(b.chars)} {t("agent.responseDetailsChars", "chars")} (~
                    {fmt(estimateTokens(b.chars))})
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between gap-[10px] rounded-[10px] border border-[var(--focus)] px-[12px] py-[8px]">
                <span className="text-[13px] font-[500] text-[var(--black)]">
                  {t("agent.responseDetailsHistory", "Conversation history")}
                  {meta.historyImages > 0
                    ? ` (${meta.historyMessages} ${t("agent.responseDetailsMessages", "messages")}, ${meta.historyImages} ${t("agent.responseDetailsImages", "images")})`
                    : ` (${meta.historyMessages} ${t("agent.responseDetailsMessages", "messages")})`}
                </span>
                <span className="text-[12px] text-[var(--gray)] whitespace-nowrap tabular-nums">
                  {fmt(meta.historyChars)} {t("agent.responseDetailsChars", "chars")} (~
                  {fmt(estimateTokens(meta.historyChars))})
                </span>
              </div>
            </div>
            <p className="text-[11px] text-[var(--gray)] leading-[1.4]">
              {t(
                "agent.responseDetailsNote",
                "Char counts above are exact (this is really what got sent, including the base persona prompt as its own row); the (~N) token figures are a rough ~4-chars-per-token estimate per block — only the totals at the top are the real, billed numbers from the API. {{total}} total chars sent to the model this turn (system prompt + injected context + conversation history).",
                { total: fmt(totalInputChars) },
              )}
            </p>
          </div>
        </div>
      )}
    </MshModal>,
    document.body,
  );
}
