import { useEffect, useRef, useState } from "react";
import { primaryButton, secondaryButton } from "./ui";

interface Props {
  initialValue: string;
  onCancel: () => void;
  onSave: (text: string) => void;
}

export function EditMessageComposer({ initialValue, onCancel, onSave }: Props) {
  const [value, setValue] = useState(initialValue);
  const ref = useRef<HTMLTextAreaElement>(null);

  const grow = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: focus and size once on mount
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    grow();
  }, []);

  const save = () => {
    const trimmed = value.trim();
    if (trimmed) onSave(trimmed);
  };

  return (
    <div className="flex w-full flex-col gap-2.5 rounded-[22px] border border-[var(--border)] bg-[var(--solid)] p-2.5">
      <textarea
        ref={ref}
        rows={1}
        value={value}
        aria-label="Edit message"
        onChange={(e) => {
          setValue(e.target.value);
          grow();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            save();
          } else if (e.key === "Escape") {
            e.preventDefault();
            onCancel();
          }
        }}
        className="chat-font max-h-[200px] min-h-[40px] w-full resize-none rounded-[14px] border border-[var(--focus)] bg-[var(--hover)] px-4 py-2.5 text-[16px] leading-[20px] font-medium text-[var(--primary)] focus:border-[var(--secondary-focus)]"
      />
      <div className="flex items-end justify-between gap-6 pr-0.5">
        <p className="max-w-[440px] text-[12px] leading-[1.4] font-medium text-[var(--gray)]">
          Saving creates a new version of your message. Switch back any time with the arrows.
        </p>
        <div className="flex shrink-0 items-center gap-1.5">
          <button type="button" onClick={onCancel} className={secondaryButton}>
            Cancel
          </button>
          <button type="button" disabled={!value.trim()} onClick={save} className={primaryButton}>
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
