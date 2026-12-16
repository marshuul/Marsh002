import { ClockwiseIcon, CropIcon, HorizontalIcon, VerticalIcon } from "../../../assets/icons";
import { useTranslation } from "../../../lib/i18n";
import MshTooltip from "../MshTooltip";

interface EditToolbarProps {
  disabled: boolean;
  cropActive: boolean;
  onFlipHorizontal: () => void;
  onFlipVertical: () => void;
  onRotateClockwise: () => void;
  onRotateCounterClockwise: () => void;
  onCrop: () => void;
}

export default function EditToolbar({
  disabled,
  cropActive,
  onFlipHorizontal,
  onFlipVertical,
  onRotateClockwise,
  onRotateCounterClockwise,
  onCrop,
}: EditToolbarProps) {
  const { t } = useTranslation();

  const btnCls =
    "w-[38px] h-[38px] flex items-center justify-center rounded-[12px] outline-none transition-colors duration-150 hover:bg-[var(--hover)] active:bg-[var(--focus)] disabled:opacity-30 disabled:pointer-events-none";

  return (
    <div
      className="flex flex-col items-center gap-[4px] p-[6px] rounded-[20px] bg-[var(--solid)] border border-[var(--border)] shadow-md"
      onClick={(e) => e.stopPropagation()}
    >
      <MshTooltip label={t("dashboard.photoFlipHorizontal")} side="right">
        <button
          type="button"
          disabled={disabled}
          onClick={onFlipHorizontal}
          aria-label={t("dashboard.photoFlipHorizontal")}
          className={btnCls}
        >
          <HorizontalIcon width={20} height={20} color="var(--primary)" />
        </button>
      </MshTooltip>
      <MshTooltip label={t("dashboard.photoFlipVertical")} side="right">
        <button
          type="button"
          disabled={disabled}
          onClick={onFlipVertical}
          aria-label={t("dashboard.photoFlipVertical")}
          className={btnCls}
        >
          <VerticalIcon width={20} height={20} color="var(--primary)" />
        </button>
      </MshTooltip>

      <div className="w-[26px] h-px bg-[var(--border)] my-[2px]" />

      <MshTooltip label={t("dashboard.photoRotateCcw")} side="right">
        <button
          type="button"
          disabled={disabled}
          onClick={onRotateCounterClockwise}
          aria-label={t("dashboard.photoRotateCcw")}
          className={btnCls}
        >
          <ClockwiseIcon width={20} height={20} color="var(--primary)" className="-scale-x-100" />
        </button>
      </MshTooltip>
      <MshTooltip label={t("dashboard.photoRotateCw")} side="right">
        <button
          type="button"
          disabled={disabled}
          onClick={onRotateClockwise}
          aria-label={t("dashboard.photoRotateCw")}
          className={btnCls}
        >
          <ClockwiseIcon width={20} height={20} color="var(--primary)" />
        </button>
      </MshTooltip>

      <div className="w-[26px] h-px bg-[var(--border)] my-[2px]" />

      <MshTooltip label={t("dashboard.photoCrop")} side="right">
        <button
          type="button"
          disabled={disabled}
          onClick={onCrop}
          aria-label={t("dashboard.photoCrop")}
          className={`${btnCls} ${cropActive ? "bg-[var(--color)] hover:bg-[var(--color-shade)]" : ""}`}
        >
          <CropIcon width={20} height={20} color={cropActive ? "var(--white)" : "var(--primary)"} />
        </button>
      </MshTooltip>
    </div>
  );
}
