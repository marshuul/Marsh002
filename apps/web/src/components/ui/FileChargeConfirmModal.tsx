import { useEffect, useState } from "react";
import { CheckIcon } from "../../assets/icons";
import { setSkipFileChargeConfirm } from "../../lib/fileChargePrefs";
import { useTranslation } from "../../lib/i18n";
import { MshModal } from "./MshModal";

export interface FileChargeConfirmRequest {
  fileName: string;
  /** "vision" — sent as images since the text isn't readable. "text" — a large clean-text extraction. */
  reason: "vision" | "text";
}

interface FileChargeConfirmModalProps {
  request: FileChargeConfirmRequest | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function FileChargeConfirmModal({
  request,
  onConfirm,
  onCancel,
}: FileChargeConfirmModalProps) {
  const { t } = useTranslation();
  const [neverShowAgain, setNeverShowAgain] = useState(false);

  useEffect(() => {
    if (request) setNeverShowAgain(false);
  }, [request]);

  const handleConfirm = () => {
    if (neverShowAgain) setSkipFileChargeConfirm(true);
    onConfirm();
  };

  return (
    <MshModal
      isOpen={!!request}
      onClose={onCancel}
      title={t("agent.fileChargeConfirmTitle", "Use a file upload?")}
      footer={
        <div className="flex items-center justify-between gap-[6px] px-[20px] pb-[20px]">
          <label className="flex items-center gap-[8px] text-[13px] font-[500] text-[var(--black)] cursor-pointer">
            <button
              type="button"
              role="checkbox"
              aria-checked={neverShowAgain}
              aria-label={t("agent.fileChargeConfirmNeverShow", "Don't ask me again")}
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
            {t("agent.fileChargeConfirmNeverShow", "Don't ask me again")}
          </label>
          <div className="flex items-center gap-[6px]">
            <button
              type="button"
              onClick={onCancel}
              className="w-auto h-[32px] px-[8px] rounded-[10px] bg-[var(--hover)] border border-[var(--focus)] text-[14px] font-[500] text-[var(--black)] hover:bg-[var(--focus)] transition-colors outline-none"
            >
              {t("common.cancel")}
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="w-auto h-[32px] px-[8px] rounded-[10px] bg-[var(--color)] hover:bg-[var(--color-shade)] text-[14px] text-[var(--white)] font-[600] transition-colors outline-none"
            >
              {t("agent.fileChargeConfirmAttach", "Attach")}
            </button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-[14px]">
        <p className="text-[14px] text-[var(--gray)] font-[500]">
          {request?.reason === "vision"
            ? t(
                "agent.fileChargeConfirmDescVision",
                "{{assistant}} can't read the text in \"{{name}}\" directly, so it'll be sent as images instead. That'll use 1 of your file uploads, but only once you actually send the message, not now.",
                { name: request?.fileName ?? "" },
              )
            : t(
                "agent.fileChargeConfirmDescText",
                '"{{name}}" is a large document. It\'ll use 1 of your file uploads once you send the message, not right now.',
                { name: request?.fileName ?? "" },
              )}
        </p>
      </div>
    </MshModal>
  );
}
