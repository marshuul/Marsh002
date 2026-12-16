import { useEffect, useRef, useState } from "react";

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
    <div className="w-full rounded-2xl border border-zinc-300 bg-white p-2.5 dark:border-zinc-700 dark:bg-zinc-900">
      <textarea
        ref={ref}
        rows={1}
        value={value}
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
        className="max-h-52 min-h-10 w-full resize-none rounded-xl border border-[var(--accent)] bg-transparent px-3 py-2"
      />
      <div className="mt-2 flex items-center justify-between gap-4">
        <p className="text-xs text-zinc-500">
          Saving creates a new version of your message. Switch back any time with the arrows.
        </p>
        <div className="flex shrink-0 gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg px-3 py-1.5 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!value.trim()}
            onClick={save}
            className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
