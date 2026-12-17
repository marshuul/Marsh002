import { THINKING_LEVELS, type ThinkingLevel } from "@marsh002/core";
import { Brain } from "lucide-react";
import { MshDropdown } from "../../../../components/ui/MshDropdown";
import MshTooltip from "../../../../components/ui/MshTooltip";
import { useAuth } from "../../../../contexts/AuthContext";
import { useTranslation } from "../../../../lib/i18n";

/** How long the model may think. It stays quiet until a level other than Auto is chosen. */
export default function ThinkingPicker({ tooltipSide }: { tooltipSide: "top" | "bottom" }) {
  const { t } = useTranslation();
  const { settings, updateSettings } = useAuth();
  const { thinking } = settings;
  // The demo has nothing to think about.
  if (settings.providers.default === "echo") return null;

  const label = (level: ThinkingLevel) => t(`thinking.${level}`);
  return (
    <MshDropdown
      title={t("thinking.title")}
      align="end"
      items={THINKING_LEVELS.map((level) => ({
        key: level,
        label: label(level),
        active: level === thinking,
        onClick: () => updateSettings((current) => ({ ...current, thinking: level })),
      }))}
      trigger={(isOpen) => (
        <MshTooltip label={t("thinking.title")} side={tooltipSide}>
          <button
            type="button"
            aria-label={`${t("thinking.title")}: ${label(thinking)}`}
            className={`h-[31px] flex items-center gap-[6px] px-[8px] rounded-[14px] transition-colors duration-150 ${
              isOpen ? "bg-[var(--secondary-focus)]" : "hover:bg-[var(--focus)]"
            } ${thinking === "auto" ? "text-[var(--gray)]" : "text-[var(--color)]"}`}
          >
            <Brain width={18} height={18} aria-hidden="true" />
            {thinking !== "auto" && (
              <span className="text-[14px] font-[500]">{label(thinking)}</span>
            )}
          </button>
        </MshTooltip>
      )}
    />
  );
}
