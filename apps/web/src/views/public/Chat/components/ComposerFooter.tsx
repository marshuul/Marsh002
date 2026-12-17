import { useTranslation } from "../../../../lib/i18n";
import ModelButton from "./ModelButton";

/** Below the message box of an open chat: the AI notice and the model in use. */
export default function ComposerFooter() {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-between gap-[12px] mt-[6px] ps-[12px] pe-[4px] @max-[500px]:gap-[6px] @max-[500px]:px-0">
      <p className="shrink-0 text-[12px] font-[500] text-[var(--black)]">
        {t("agent.aiDisclaimer")}
      </p>
      <ModelButton variant="footer" />
    </div>
  );
}
