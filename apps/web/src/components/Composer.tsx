import { useEffect, useRef, useState } from "react";
import { ArrowUpIcon, StopIcon } from "./Icons";
import { MshTooltip } from "./msh";

interface Props {
  busy: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  autoFocus?: boolean;
  placeholder?: string;
}

const MAX_HEIGHT = 400;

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
    <div className="flex w-full items-end gap-2 rounded-[24px] border border-[var(--border)] bg-[var(--solid)] py-2.5 pr-3.5 pl-[18px] shadow-[0px_4px_14px_#00000020] transition-all duration-300 ease-out focus-within:border-[var(--secondary-hover)]">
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
        className="chat-font block max-h-[400px] min-h-[34px] w-full resize-none overscroll-contain bg-transparent py-[5px] text-[16px] leading-[1.5] font-medium text-[var(--primary)] placeholder:text-[var(--gray)]"
      />
      <div className="flex shrink-0 items-center pb-px">
        {busy ? (
          <MshTooltip label="Stop" side="top">
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop"
              className="flex h-[31px] w-[40px] shrink-0 items-center justify-center rounded-[14px] bg-[var(--error-background)] text-[var(--error-text)] transition-colors duration-200 hover:opacity-80"
            >
              <StopIcon size={18} />
            </button>
          </MshTooltip>
        ) : (
          <MshTooltip label="Send" side="top">
            <button
              type="button"
              onClick={submit}
              disabled={!canSend}
              aria-label="Send"
              className={`flex h-[31px] w-[40px] shrink-0 items-center justify-center rounded-[14px] transition-all duration-200 ${
                canSend
                  ? "bg-[var(--color)] text-[var(--white)] hover:opacity-90"
                  : "cursor-not-allowed bg-[var(--focus)] text-[var(--gray)]"
              }`}
            >
              <ArrowUpIcon size={20} />
            </button>
          </MshTooltip>
        )}
      </div>
    </div>
  );
}
