import { SparkIcon } from "../../../../assets/icons";
import { useTranslation } from "../../../../lib/i18n";

interface ChatRetryFallbackProps {
  onRetry: () => void;
}
export default function ChatRetryFallback({ onRetry }: ChatRetryFallbackProps) {
  const { t, i18n } = useTranslation();

  return (
    <div className="flex items-center gap-[8px] py-[6px] rtl:text-right" dir={i18n.dir()}>
      <span className="w-[18px] shrink-0">
        <SparkIcon className="w-[20px] h-[20px]" color="var(--gray)" />
      </span>
      <p className="text-[15px] font-[500] text-[var(--gray)] italic">
        {t("agent.retryFallback.message")}{" "}
        <span
          role="button"
          tabIndex={0}
          onClick={onRetry}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onRetry();
            }
          }}
          className="not-italic text-[var(--link-color)] underline font-[600] cursor-pointer outline-none transition-opacity duration-200 ease hover:opacity-60"
        >
          {t("agent.retryFallback.action")}
        </span>
      </p>
    </div>
  );
}
