import type { Message as MessageType } from "@marsh002/core";
import { type ReactNode, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CodeBlock } from "./CodeBlock";
import { CheckIcon, CopyIcon, EditIcon, RefreshIcon } from "./Icons";
import { iconButton } from "./ui";

interface Props {
  author: MessageType["role"];
  content: string;
  tokens?: { input: number | null; output: number | null };
  /** Version switcher, shown under the message when it has siblings. */
  switcher?: ReactNode;
  onEdit?: () => void;
  onRegenerate?: () => void;
}

const actionsVisibility =
  "opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100";

export function Message({ author, content, tokens, switcher, onEdit, onRegenerate }: Props) {
  const isUser = author === "user";
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable (insecure context or denied) */
    }
  };

  const actions = (
    <div className={`flex items-center gap-0.5 ${actionsVisibility}`}>
      <button type="button" onClick={copy} aria-label="Copy" className={iconButton}>
        {copied ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
      </button>
      {onEdit && (
        <button type="button" onClick={onEdit} aria-label="Edit" className={iconButton}>
          <EditIcon size={15} />
        </button>
      )}
      {onRegenerate && (
        <button type="button" onClick={onRegenerate} aria-label="Regenerate" className={iconButton}>
          <RefreshIcon size={15} />
        </button>
      )}
    </div>
  );

  if (isUser) {
    return (
      <div className="group flex w-full flex-col items-end">
        <div className="max-w-[80%] rounded-[32px] border border-[var(--secondary-hover)] bg-[var(--shiny)] px-5 py-3.5 text-[16px] leading-[1.4] font-medium break-words whitespace-pre-wrap text-[var(--black)] shadow-sm">
          {content}
        </div>
        <div className="mt-1 flex min-h-[26px] items-center gap-1 px-3">
          {switcher}
          {actions}
        </div>
      </div>
    );
  }

  return (
    <div className="group flex w-full min-w-0 flex-col">
      <div className="prose-chat max-w-full break-words">
        {/* react-markdown does not render raw HTML, so model output cannot inject markup. */}
        <Markdown remarkPlugins={[remarkGfm]} components={{ pre: CodeBlock }}>
          {content}
        </Markdown>
      </div>
      <div className="mt-1 flex min-h-[26px] items-center gap-1">
        {switcher}
        {tokens?.output != null && (
          <span className="px-1 text-[12px] text-[var(--gray)]">
            {tokens.input ?? 0} in · {tokens.output} out
          </span>
        )}
        {actions}
      </div>
    </div>
  );
}
