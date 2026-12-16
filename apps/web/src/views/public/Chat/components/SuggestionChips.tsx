import { useAuth } from "../../../../contexts/AuthContext";

interface SuggestionChipsProps {
  onSelect: (text: string) => void;
}

export default function SuggestionChips({ onSelect }: SuggestionChipsProps) {
  const { suggestions } = useAuth();
  return (
    <div className="w-full flex flex-wrap items-center justify-center gap-[8px]">
      {suggestions.map((label, i) => {
        return (
          <button
            key={label}
            type="button"
            onClick={() => onSelect(label)}
            style={{
              animation: "chat-chip-in 200ms ease both",
              animationDelay: `${i * 90}ms`,
            }}
            className="w-auto h-[31px] items-center justify-center flex bg-[var(--solid)] border border-[var(--border)] rounded-[10px] px-[8px] pb-[1px] hover:bg-[var(--white)]"
          >
            <p className="text-[14px] text-[var(--black)] font-[500]">{label}</p>
          </button>
        );
      })}
    </div>
  );
}
