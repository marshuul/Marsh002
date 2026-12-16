import { useRef } from "react";
import {
  CloseIcon,
  ContentIcon,
  DocIcon,
  DownloadIcon,
  PpdfIcon,
  PptIcon,
  TxtIcon,
} from "../../../../assets/icons";
import { useTranslation } from "../../../../lib/i18n";
import type { PastedContent } from "../../../../types/agent";
import { pasteTitle } from "../lib/pasteDetection";

function extensionOf(name: string | undefined): string {
  if (!name) return "";
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}

function defaultIconFor(sourceFileName: string | undefined) {
  const iconProps = { width: 25, height: 25, color: "var(--white)" };
  switch (extensionOf(sourceFileName)) {
    case "pdf":
      return <PpdfIcon {...iconProps} />;
    case "txt":
      return <TxtIcon {...iconProps} />;
    case "pptx":
      return <PptIcon {...iconProps} />;
    case "docx":
      return <DocIcon {...iconProps} />;
    default:
      return <ContentIcon {...iconProps} />;
  }
}

interface PastedContentBlockProps {
  data: PastedContent;
  variant: "pending" | "sent" | "stash";
  onOpen: () => void;
  onRemove?: () => void;
  onDownload?: () => void;
  className?: string;

  title?: string;
  icon?: React.ReactNode;
  subtitle?: React.ReactNode;
  removeAriaLabel?: string;
}

export default function PastedContentBlock({
  data,
  variant,
  onOpen,
  onRemove,
  onDownload,
  className = "",
  title,
  icon,
  subtitle,
  removeAriaLabel,
}: PastedContentBlockProps) {
  const { t } = useTranslation();
  const resolvedTitle = title ?? pasteTitle(data.text);
  const cardRef = useRef<HTMLDivElement>(null);

  function bounceCard() {
    const el = cardRef.current;
    if (!el) return;
    el.classList.remove("bacleo-btn-clicked");
    void el.offsetWidth;
    el.classList.add("bacleo-btn-clicked");
  }

  return (
    <div
      ref={cardRef}
      className={`w-auto h-auto flex items-center gap-[30px] rounded-[22px] overflow-hidden bg-[var(--hover)] border border-[var(--focus)] hover:bg-[var(--secondary-hover)] transition-colors duration-150 ${className}`}
    >
      <button
        type="button"
        onClick={() => {
          bounceCard();
          onOpen();
        }}
        className="no-click-effect flex items-center gap-[8px] p-[10px] outline-none cursor-pointer text-start transition-colors duration-150"
      >
        <div className="w-[40px] h-[40px] rounded-[16px] shrink-0 flex items-center justify-center bg-[var(--success)] pl-[1px]">
          {icon ?? defaultIconFor(data.sourceFileName)}
        </div>
        <div className="flex flex-col justify-center">
          <p className="text-[14px] font-[600] text-[var(--primary)] leading-[18px] whitespace-nowrap">
            {resolvedTitle}
          </p>
          <p className="text-[12px] font-[500] text-[var(--text)] whitespace-nowrap">
            {subtitle ?? t("agent.pasteClickPreview", "Click to preview or edit")}
          </p>
        </div>
      </button>
      <button
        type="button"
        onClick={() => {
          if (variant === "sent") onDownload?.();
          else onRemove?.();
        }}
        aria-label={
          removeAriaLabel ??
          (variant === "sent"
            ? t("agent.actDownloadTxt", "Download as TXT")
            : t("agent.removePastedContent", "Remove pasted content"))
        }
        className="shrink-0 me-[12px] w-[36px] h-[36px] rounded-[14px] flex items-center justify-center text-[var(--black)] hover:bg-[var(--focus)] transition-colors duration-200 ease"
      >
        {variant === "sent" ? (
          <DownloadIcon width={21} height={21} />
        ) : (
          <CloseIcon width={21} height={21} />
        )}
      </button>
    </div>
  );
}
