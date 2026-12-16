import { Check } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon, CopyIcon } from "../../../../assets/icons";
import { candyBarState } from "../../../../components/ui/candyBar/candyBarState";
import { MshModal } from "../../../../components/ui/MshModal";
import MshTooltip from "../../../../components/ui/MshTooltip";
import { useIconClickBounce } from "../../../../hooks/useIconClickBounce";
import { useTranslation } from "../../../../lib/i18n";
import type { PastedContent } from "../../../../types/agent";
import { formatPasteSize, measurePastedContent } from "../lib/pasteDetection";

interface PastedContentModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: PastedContent;
  readOnly: boolean;
  onSave?: (next: PastedContent) => void;
}

function Dot() {
  return <span className="w-[3px] h-[3px] rounded-full bg-[var(--gray)] shrink-0" />;
}

export default function PastedContentModal({
  isOpen,
  onClose,
  data,
  readOnly,
  onSave,
}: PastedContentModalProps) {
  const { t } = useTranslation();
  const [text, setText] = useState(data.text);
  // Frozen alongside `text` (see the effect below) rather than read straight
  // off `data`  -  the parent resets `data` to a blank placeholder the instant
  // `onClose` fires, but the modal itself keeps rendering for another beat
  // while its close transition plays. Reading `data.sourceFileName` directly
  // in the title made it visibly flash back to "Pasted Content" mid-close.
  const [sourceFileName, setSourceFileName] = useState(data.sourceFileName);
  const [sourceFileId, setSourceFileId] = useState(data.sourceFileId);
  const [copied, setCopied] = useState(false);
  const copyBounce = useIconClickBounce("paste-copy");

  useEffect(() => {
    if (!isOpen) return;
    setText(data.text);
    setSourceFileName(data.sourceFileName);
    setSourceFileId(data.sourceFileId);
    setCopied(false);
  }, [isOpen, data.text, data.sourceFileName, data.sourceFileId]);

  const live = useMemo(() => {
    const measured = measurePastedContent(text, data.id);
    // Editing the text doesn't change which file it came from  -  carry the
    // file association forward, or a save here would silently detach it
    // (losing its filename title and dropping it from the file quota count).
    return {
      ...measured,
      sourceFileName,
      sourceFileId,
      sizeLabel: formatPasteSize(measured.text),
    };
  }, [text, data.id, sourceFileName, sourceFileId]);
  const dirty = !readOnly && text !== data.text;

  function handleSave() {
    if (!dirty) return;
    onSave?.(live);
    onClose();
  }

  function handleCopy() {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(true);
        copyBounce.trigger();
        setTimeout(() => {
          setCopied(false);
          copyBounce.trigger();
        }, 1500);
      })
      .catch(() => {
        candyBarState.show({
          message: t(
            "agent.copyFailed",
            "We couldn't copy that. Try selecting the text and copying it by hand.",
          ),
          closeLabel: t("common.close"),
        });
      });
  }

  const title = (
    <div className="w-full flex items-center justify-between gap-[16px] py-[2px]">
      <div className="min-w-0 flex flex-col gap-[4px] pt-[10px]">
        <span className="text-[21px] font-[600] text-[var(--black)] truncate leading-[21px]">
          {sourceFileName || t("agent.pastedContentModalTitle", "Pasted Content")}
        </span>
        <div className="flex items-center gap-[8px] text-[13px] font-[500] text-[var(--gray)]">
          <span>{live.sizeLabel}</span>
          <Dot />
          <span>
            {t("agent.pastedLines", "{{count}} lines", {
              count: live.lineCount,
            })}
          </span>
          <Dot />
          <span>
            {t("agent.pastedChars", "{{count}} chars", {
              count: live.charCount,
            })}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-[10px] shrink-0">
        <MshTooltip label={copied ? t("agent.pasteCopied", "Copied!") : t("agent.actCopy")}>
          <button
            type="button"
            onClick={handleCopy}
            aria-label={t("agent.actCopy")}
            data-modal-skip-autofocus="true"
            className="w-[24px] h-[24px] flex items-center justify-center text-[var(--black)] transition-opacity hover:opacity-60"
          >
            {copied ? (
              <Check key={copyBounce.bounceKey} className={copyBounce.bounceClassName} size={24} />
            ) : (
              <CopyIcon
                key={copyBounce.bounceKey}
                className={copyBounce.bounceClassName}
                width={19}
                height={19}
              />
            )}
          </button>
        </MshTooltip>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("common.close")}
          className="w-[24px] h-[24px] flex items-center justify-center text-[var(--black)] transition-opacity hover:opacity-60"
        >
          <CloseIcon color="var(--black)" width={25} height={25} />
        </button>
      </div>
    </div>
  );

  if (typeof document === "undefined") return null;
  return createPortal(
    <MshModal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      maxWidth="max-w-[700px]"
      fullHeight
      hideCloseButton
      footer={
        !readOnly ? (
          <div className="flex items-center justify-end gap-[8px] px-[20px] pb-[20px]">
            <button
              type="button"
              onClick={handleSave}
              disabled={!dirty}
              className={[
                "h-[34px] px-[14px] rounded-[12px] text-[14px] font-[600] transition-colors",
                dirty
                  ? "bg-[var(--color)] text-[var(--white)] hover:bg-[var(--color-shade)] cursor-pointer"
                  : "bg-[var(--focus)] text-[var(--gray)] cursor-not-allowed",
              ].join(" ")}
            >
              {t("agent.saveChanges", "Save changes")}
            </button>
          </div>
        ) : undefined
      }
    >
      <div className="h-full min-h-[50vh] flex flex-col">
        <textarea
          value={text}
          readOnly={readOnly}
          onChange={(e) => {
            if (readOnly) return;
            setText(e.target.value);
          }}
          className={`flex-1 w-full resize-none bg-[var(--hover)] border border-[var(--focus)] rounded-[16px] px-[16px] py-[14px] text-[15px] leading-[1.5] text-[var(--black)] font-[500] whitespace-pre-wrap overflow-y-auto overscroll-contain ${
            readOnly ? "cursor-default" : ""
          }`}
          style={{ contain: "content" }}
          spellCheck={false}
        />
      </div>
    </MshModal>,
    document.body,
  );
}
