import { normalizeConversationTitle } from "@marsh002/core";
import { type KeyboardEvent, useRef, useState } from "react";
import { useTranslation } from "../../../../lib/i18n";

interface ChatTitleProps {
  title: string;
  /** The assistant is still naming the chat. */
  generating: boolean;
  onRename: (title: string) => void;
}

const textClassName = "text-[16px] font-[500] leading-[30px] whitespace-pre px-[10px]";

/**
 * The open chat's name. It is one field the whole time: a click only changes how it looks, so
 * nothing moves when it becomes editable. Enter or clicking away saves, Escape cancels.
 */
export default function ChatTitle({ title, generating, onRename }: ChatTitleProps) {
  const { t } = useTranslation();
  const name = normalizeConversationTitle(title) || t("agent.newChat", "New Chat");
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);
  const editing = draft !== null;

  if (generating)
    return (
      <p className={`shimmer-text truncate ${textClassName}`}>
        {t("agent.generatingTitle", "Generating...")}
      </p>
    );

  const finish = () => {
    const next = draft?.trim();
    if (!cancelled.current && next && next !== name) onRename(next);
    cancelled.current = false;
    setDraft(null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Enter can also confirm a word in an input method, which must not save yet.
    if (event.nativeEvent.isComposing || (event.key !== "Enter" && event.key !== "Escape")) return;
    event.preventDefault();
    event.stopPropagation();
    cancelled.current = event.key === "Escape";
    event.currentTarget.blur();
  };

  return (
    <div className="grid min-w-0 max-w-[460px]">
      {/* Gives the field the width of its text. */}
      <span
        aria-hidden="true"
        className={`invisible col-start-1 row-start-1 overflow-hidden border border-transparent ${textClassName}`}
      >
        {draft ?? name}
      </span>
      <input
        dir="auto"
        // Inputs are about 20 letters wide on their own. The hidden text above decides instead.
        size={1}
        aria-label={t("agent.renameChat")}
        maxLength={80}
        spellCheck={false}
        value={draft ?? name}
        onFocus={() => setDraft(name)}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={finish}
        className={`col-start-1 row-start-1 w-full min-w-[60px] h-[32px] rounded-[12px] border text-ellipsis text-[var(--black)] !transition-[background-color,border-color,outline-color] duration-200 ${textClassName} ${
          editing
            ? "bg-[var(--hover)] border-[var(--focus)]"
            : "cursor-pointer bg-transparent border-transparent hover:bg-[var(--secondary-hover)]"
        }`}
      />
    </div>
  );
}
