import { useEffect, useState } from "react";
import { CheckIcon, CopyIcon } from "../../assets/icons";
import { setSkipExternalLinkConfirm } from "../../lib/externalLinkPrefs";
import { useTranslation } from "../../lib/i18n";
import IconSwitch from "./IconSwitch";
import { MshModal } from "./MshModal";

interface ExternalLinkModalProps {
  url: string | null;
  onClose: () => void;
}

function prettifyUrl(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname === "/" ? "" : u.pathname;
    return `${u.host}${path}${u.search}${u.hash}`;
  } catch {
    return url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
  }
}

export default function ExternalLinkModal({ url, onClose }: ExternalLinkModalProps) {
  const { t } = useTranslation();
  const [neverShowAgain, setNeverShowAgain] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (url) setNeverShowAgain(false);
  }, [url]);

  const handleCopy = () => {
    if (!url) return;
    navigator.clipboard
      .writeText(url)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  };

  const handleOpen = () => {
    if (!url) return;
    if (neverShowAgain) setSkipExternalLinkConfirm(true);
    window.open(url, "_blank", "noopener,noreferrer");
    onClose();
  };

  return (
    <MshModal
      isOpen={!!url}
      onClose={onClose}
      title={t("agent.externalLinkTitle", "External link")}
      footer={
        <div className="flex items-center justify-between gap-[6px] px-[20px] pb-[20px]">
          <label className="flex items-center gap-[8px] text-[13px] font-[500] text-[var(--black)] cursor-pointer">
            <button
              type="button"
              role="checkbox"
              aria-checked={neverShowAgain}
              aria-label={t("agent.externalLinkNeverShow", "Never show again")}
              onClick={() => setNeverShowAgain((v) => !v)}
              className={`w-[22px] h-[22px] flex items-center justify-center rounded-[8px] border transition-colors duration-200 ease outline-none ${
                neverShowAgain
                  ? "bg-[var(--color)] border-[var(--color)]"
                  : "bg-[var(--hover)] border-[var(--secondary-hover)]"
              }`}
            >
              <CheckIcon
                width={17}
                height={17}
                className={`transition-colors duration-200 ease ${
                  neverShowAgain ? "text-[var(--white)]" : "text-transparent"
                }`}
              />
            </button>
            {t("agent.externalLinkNeverShow", "Never show again")}
          </label>
          <div className="flex items-center gap-[6px]">
            <button
              type="button"
              onClick={onClose}
              className="w-auto h-[32px] px-[8px] rounded-[10px] bg-[var(--hover)] border border-[var(--focus)] text-[14px] font-[500] text-[var(--black)] hover:bg-[var(--focus)] transition-colors outline-none"
            >
              {t("common.cancel", "Cancel")}
            </button>
            <button
              type="button"
              onClick={handleOpen}
              className="w-auto h-[32px] px-[8px] rounded-[10px] bg-[var(--color)] hover:bg-[var(--color-shade)] text-[14px] text-[var(--white)] font-[600] transition-colors outline-none"
            >
              {t("agent.externalLinkOpen", "Open link")}
            </button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-[14px]">
        <p className="text-[14px] text-[var(--gray)] font-[500]">
          {t("agent.externalLinkDesc", "You're about to leave Marsh002 to visit an external link:")}
        </p>
        <div className="flex items-center gap-[8px] w-full h-[40px] bg-[var(--hover)] border border-[var(--secondary-hover)] rounded-[14px] pl-[12px] pr-[5px]">
          <span
            dir="ltr"
            className="flex-1 min-w-0 truncate text-[14px] text-[var(--black)] font-[500] pb-[2px]"
          >
            {url ? prettifyUrl(url) : ""}
          </span>
          <button
            type="button"
            onClick={handleCopy}
            aria-label={t("agent.actCopy", "Copy")}
            className="shrink-0 w-[29px] h-[29px] flex items-center justify-center rounded-[10px] text-[var(--gray)] hover:bg-[var(--secondary-hover)] hover:text-[var(--black)] transition-colors outline-none"
          >
            <IconSwitch
              active={copied}
              onIcon={<CheckIcon width={18} height={18} />}
              offIcon={<CopyIcon width={17} height={17} />}
            />
          </button>
        </div>
      </div>
    </MshModal>
  );
}
