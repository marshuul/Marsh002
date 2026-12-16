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
    "rounded px-1.5 py-0.5 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900 disabled:opacity-30 disabled:hover:bg-transparent dark:hover:bg-zinc-800 dark:hover:text-zinc-100";
  return (
    <div className="flex items-center text-xs text-zinc-500">
      <button
        type="button"
        aria-label="Previous version"
        disabled={disabled || index === 0}
        onClick={onPrevious}
        className={button}
      >
        ‹
      </button>
      <span className="tabular-nums">
        {index + 1} / {total}
      </span>
      <button
        type="button"
        aria-label="Next version"
        disabled={disabled || index === total - 1}
        onClick={onNext}
        className={button}
      >
        ›
      </button>
    </div>
  );
}
