import { useState } from "react";

interface Props {
  busy: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
}

export function Composer({ busy, onSend, onStop }: Props) {
  const [text, setText] = useState("");

  const submit = () => {
    const value = text.trim();
    if (!value || busy) return;
    onSend(value);
    setText("");
  };

  return (
    <div className="border-t border-zinc-200 p-3 dark:border-zinc-800">
      <div className="mx-auto flex max-w-3xl items-end gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          rows={1}
          placeholder="Message… (Shift+Enter for a new line)"
          className="max-h-48 min-h-11 flex-1 resize-none rounded-xl border border-zinc-300 bg-transparent px-3 py-2.5 focus:border-[var(--accent)] dark:border-zinc-700"
        />
        {busy ? (
          <button
            type="button"
            onClick={onStop}
            className="h-11 rounded-xl border border-zinc-300 px-4 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Stop
          </button>
        ) : (
          <button
            type="button"
            onClick={submit}
            disabled={!text.trim()}
            className="h-11 rounded-xl bg-[var(--accent)] px-4 font-medium text-white disabled:opacity-40"
          >
            Send
          </button>
        )}
      </div>
    </div>
  );
}
