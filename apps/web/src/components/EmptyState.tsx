import { Composer } from "./Composer";
import { SuggestionChips } from "./SuggestionChips";
import { VoidOrb } from "./VoidOrb";

interface Props {
  assistantName: string;
  suggestions: readonly string[];
  busy?: boolean;
  onSend: (text: string) => void;
}

/** The new-chat screen: the assistant's mark, a prompt, a centered composer and suggestions. */
export function EmptyState({ assistantName, suggestions, busy = false, onSend }: Props) {
  return (
    <div className="flex h-full flex-col items-center justify-center overflow-hidden px-4">
      <div className="animate-fade-up flex w-full max-w-[680px] flex-col items-center gap-[30px]">
        <div className="flex flex-col items-center gap-4 text-center">
          <VoidOrb size={64} label={assistantName} />
          <p className="text-[22px] font-semibold text-[var(--primary)]">What are we working on?</p>
        </div>
        <Composer
          busy={busy}
          onSend={onSend}
          onStop={() => {}}
          autoFocus
          placeholder={`Message ${assistantName}`}
        />
        <SuggestionChips suggestions={suggestions} onSelect={onSend} />
      </div>
    </div>
  );
}
