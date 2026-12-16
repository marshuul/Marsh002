import { useEffect, useRef, useState } from "react";
import { ArrowUpIcon, StopIcon } from "./Icons";

interface Props {
  busy: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  autoFocus?: boolean;
  placeholder?: string;
}

const MAX_HEIGHT = 200;

/** The message box: rounded card with an auto-growing textarea and a send/stop button. */
export function Composer({ busy, onSend, onStop, autoFocus, placeholder = "Message" }: Props) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: resize whenever the text changes
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
  }, [text]);

  const submit = () => {
    const value = text.trim();
    if (!value || busy) return;
    onSend(value);
    setText("");
  };

  const canSend = text.trim().length > 0 && !busy;

  return (
    <div className="flex w-full items-end gap-2 rounded-[24px] border border-[var(--border)] bg-[var(--solid)] py-2.5 pr-3.5 pl-4 shadow-[0px_4px_14px_#00000020] transition-colors duration-300 focus-within:border-[var(--secondary-focus)]">
      <textarea
        ref={ref}
        rows={1}
        value={text}
        // biome-ignore lint/a11y/noAutofocus: the empty state is a single-purpose screen
        autoFocus={autoFocus}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder={placeholder}
        aria-label="Message"
        className="max-h-[200px] min-h-[34px] flex-1 resize-none bg-transparent py-1 text-[16px] leading-[24px] font-medium text-[var(--primary)] placeholder:text-[var(--gray)]"
      />
      {busy ? (
        <button
          type="button"
          onClick={onStop}
          aria-label="Stop"
          className="flex h-[34px] w-[42px] shrink-0 items-center justify-center rounded-[14px] bg-[var(--secondary-focus)] text-[var(--primary)] transition-colors hover:bg-[var(--focus)]"
        >
          <StopIcon size={16} />
        </button>
      ) : (
        <button
          type="button"
          onClick={submit}
          disabled={!canSend}
          aria-label="Send"
          className="flex h-[34px] w-[42px] shrink-0 items-center justify-center rounded-[14px] bg-[var(--color)] text-[var(--white)] transition-opacity hover:opacity-90 disabled:opacity-30"
        >
          <ArrowUpIcon size={20} />
        </button>
      )}
    </div>
  );
}
