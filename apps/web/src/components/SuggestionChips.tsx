interface Props {
  suggestions: readonly string[];
  onSelect: (text: string) => void;
}

export function SuggestionChips({ suggestions, onSelect }: Props) {
  return (
    <div className="flex w-full flex-wrap items-center justify-center gap-2">
      {suggestions.map((label, i) => (
        <button
          key={label}
          type="button"
          onClick={() => onSelect(label)}
          style={{ animation: "chip-in 200ms ease both", animationDelay: `${i * 90}ms` }}
          className="flex h-[31px] items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--solid)] px-2 pb-px text-[14px] font-medium text-[var(--black)] hover:bg-[var(--white)]"
        >
          {label}
        </button>
      ))}
    </div>
  );
}
