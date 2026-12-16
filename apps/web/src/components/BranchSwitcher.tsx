import { ChevronLeftIcon, ChevronRightIcon } from "./Icons";
import { MshTooltip } from "./msh";
import { actionButton } from "./ui";

interface Props {
  index: number;
  total: number;
  disabled?: boolean;
  onPrevious: () => void;
  onNext: () => void;
}

/** "‹ 2 / 3 ›" control for moving between edited or regenerated versions of a message. */
export function BranchSwitcher({ index, total, disabled, onPrevious, onNext }: Props) {
  return (
    <div className="flex items-center gap-0.5 text-[13px] font-medium text-[var(--gray)]">
      <MshTooltip label="Previous version" side="top">
        <button
          type="button"
          aria-label="Previous version"
          disabled={disabled || index === 0}
          onClick={onPrevious}
          className={actionButton}
        >
          <ChevronLeftIcon size={22} />
        </button>
      </MshTooltip>
      <span className="min-w-8 text-center tabular-nums">
        {index + 1} / {total}
      </span>
      <MshTooltip label="Next version" side="top">
        <button
          type="button"
          aria-label="Next version"
          disabled={disabled || index === total - 1}
          onClick={onNext}
          className={actionButton}
        >
          <ChevronRightIcon size={22} />
        </button>
      </MshTooltip>
    </div>
  );
}
