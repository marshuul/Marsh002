import { ChevronLeftIcon, ChevronRightIcon } from "./Icons";

interface Props {
  index: number;
  total: number;
  disabled?: boolean;
  onPrevious: () => void;
  onNext: () => void;
}

/** "‹ 2 / 3 ›" control for moving between edited or regenerated versions of a message. */
export function BranchSwitcher({ index, total, disabled, onPrevious, onNext }: Props) {
  const button =
    "flex size-[26px] items-center justify-center rounded-[7px] text-[var(--gray)] transition-colors hover:bg-[var(--secondary-focus)] hover:text-[var(--black)] disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <div className="flex items-center text-[12px] text-[var(--gray)]">
      <button
        type="button"
        aria-label="Previous version"
        disabled={disabled || index === 0}
        onClick={onPrevious}
        className={button}
      >
        <ChevronLeftIcon size={14} />
      </button>
      <span className="min-w-8 text-center tabular-nums">
        {index + 1} / {total}
      </span>
      <button
        type="button"
        aria-label="Next version"
        disabled={disabled || index === total - 1}
        onClick={onNext}
        className={button}
      >
        <ChevronRightIcon size={14} />
      </button>
    </div>
  );
}
