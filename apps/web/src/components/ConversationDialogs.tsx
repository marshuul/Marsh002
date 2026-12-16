import type { Conversation } from "@marsh002/core";
import { useEffect, useRef, useState } from "react";
import { MshModal } from "./msh";
import { inputClass, primaryButton, secondaryButton } from "./ui";

interface RenameProps {
  conversation: Conversation | null;
  onClose: () => void;
  onSave: (id: string, title: string) => void;
}

export function RenameDialog({ conversation, onClose, onSave }: RenameProps) {
  const [title, setTitle] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Load the current title, then select it so typing replaces it.
  useEffect(() => {
    setTitle(conversation?.title ?? "");
    if (!conversation) return;
    const frame = requestAnimationFrame(() => inputRef.current?.select());
    return () => cancelAnimationFrame(frame);
  }, [conversation]);

  const save = () => {
    const trimmed = title.trim();
    if (conversation && trimmed) onSave(conversation.id, trimmed);
  };

  return (
    <MshModal
      isOpen={conversation !== null}
      onClose={onClose}
      title="Rename chat"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryButton}>
            Cancel
          </button>
          <button type="button" onClick={save} disabled={!title.trim()} className={primaryButton}>
            Save
          </button>
        </div>
      }
    >
      <input
        ref={inputRef}
        value={title}
        maxLength={200}
        aria-label="Chat title"
        data-autofocus
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => event.key === "Enter" && save()}
        className={inputClass}
      />
    </MshModal>
  );
}

interface DeleteProps {
  conversation: Conversation | null;
  onClose: () => void;
  onConfirm: (conversation: Conversation) => void;
}

export function DeleteDialog({ conversation, onClose, onConfirm }: DeleteProps) {
  return (
    <MshModal
      isOpen={conversation !== null}
      onClose={onClose}
      title="Delete chat?"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryButton}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => conversation && onConfirm(conversation)}
            className="flex h-[32px] items-center justify-center rounded-[12px] bg-[var(--error-background)] px-3 text-[16px] font-semibold text-[var(--error-text)] transition-opacity hover:opacity-80"
          >
            Delete
          </button>
        </div>
      }
    >
      <p className="text-[15px] font-medium text-[var(--text)]">
        “{conversation?.title}” and all of its messages will be permanently deleted.
      </p>
    </MshModal>
  );
}
