import { useRef } from "react";
import { CloseIcon, ImageIcon } from "../../../../assets/icons";
import MshTooltip from "../../../../components/ui/MshTooltip";
import { useImageViewer } from "../../../../contexts/ImageViewerContext";
import { useTranslation } from "../../../../lib/i18n";

function truncateTooltipName(name: string): string {
  if (name.length <= 30) return name;
  const dotIndex = name.lastIndexOf(".");
  const ext = dotIndex !== -1 && name.length - dotIndex <= 8 ? name.slice(dotIndex) : "";
  return `${name.slice(0, 27)}---${ext}`;
}

export interface ImageAttachmentSibling {
  name: string;
  dataUrl?: string;
}

interface ImageAttachmentBlockProps {
  name: string;

  dataUrl?: string;
  /** The picture is gone for good, rather than still loading. */
  missing?: boolean;
  onRemove?: () => void;
  removeAriaLabel?: string;
  siblings?: ImageAttachmentSibling[];

  index?: number;
}

export default function ImageAttachmentBlock({
  name,
  dataUrl,
  missing = false,
  onRemove,
  removeAriaLabel,
  siblings,
  index,
}: ImageAttachmentBlockProps) {
  const { t } = useTranslation();
  const { openImageViewer } = useImageViewer();
  const previewRef = useRef<HTMLDivElement>(null);

  const tooltipLabel = !missing
    ? truncateTooltipName(name)
    : t("agent.imageNoLongerAvailable", "Image no longer available");

  return (
    <div className="relative w-[90px] h-[90px] shrink-0 rounded-[22px] overflow-hidden bg-[var(--focus)] border border-[var(--focus)]">
      <MshTooltip label={tooltipLabel} side="top" className="w-full h-full">
        <div
          ref={previewRef}
          onClick={() => {
            if (!dataUrl || !previewRef.current) return;
            const list = siblings ?? [{ name, dataUrl }];
            const myOriginalIndex = index ?? 0;
            const group = list
              .map((img, originalIndex) => ({ ...img, originalIndex }))
              .filter((img): img is typeof img & { dataUrl: string } => !!img.dataUrl);
            const startAt = Math.max(
              0,
              group.findIndex((img) => img.originalIndex === myOriginalIndex),
            );
            openImageViewer(
              group.map((img) => ({ src: img.dataUrl, name: img.name })),
              startAt,
              previewRef.current,
            );
          }}
          className={`w-full h-full flex items-center justify-center ${dataUrl ? "cursor-pointer" : missing ? "" : "animate-pulse"}`}
        >
          {dataUrl ? (
            <img
              src={dataUrl}
              alt={name}
              className="w-full h-full object-cover"
              draggable={false}
            />
          ) : (
            <ImageIcon width={28} height={28} color="var(--gray)" />
          )}
        </div>
      </MshTooltip>
      {onRemove && (
        <div className="absolute top-[6px] end-[6px] w-[18px] h-[18px]">
          <MshTooltip label={t("agent.remove", "Remove")} side="top" className="w-full h-full">
            <button
              type="button"
              onClick={onRemove}
              aria-label={removeAriaLabel ?? t("agent.removeImage", "Remove image")}
              className="w-full h-full rounded-full flex items-center justify-center bg-[#fff] hover:bg-[#d8d8d8] transition-colors duration-150"
            >
              <CloseIcon width={16} height={16} color="#000" />
            </button>
          </MshTooltip>
        </div>
      )}
    </div>
  );
}
