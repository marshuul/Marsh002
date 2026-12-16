import type { Message as MessageType } from "@marsh002/core";
import { type ReactNode, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CodeBlock } from "./CodeBlock";
import { CheckIcon, CopyIcon, EditIcon, ResetIcon } from "./Icons";
import { MshTooltip } from "./msh";
import { actionButton, miniButton } from "./ui";

interface Props {
  author: MessageType["role"];
  content: string;
  tokens?: { input: number | null; output: number | null };
  /** Version switcher, shown under the message when it has siblings. */
  switcher?: ReactNode;
  /** Keep the action row visible (used for the latest reply). */
  persistActions?: boolean;
  onEdit?: () => void;
  onRegenerate?: () => void;
}

const hoverReveal =
  "opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100";

export function Message({
  author,
  content,
  tokens,
  switcher,
  persistActions,
  onEdit,
  onRegenerate,
}: Props) {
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

  if (isUser) {
    return (
      <div className="group flex w-full flex-col items-end">
        <div className="chat-font w-full max-w-[80%] self-end rounded-[32px] border border-[var(--secondary-hover)] bg-[var(--shiny)] px-5 py-3.5 text-[16px] leading-[1.4] font-medium break-words whitespace-pre-wrap text-[var(--black)] shadow-sm">
          {content}
        </div>
        <div className="flex min-h-[26px] items-center gap-0.5 px-5 pt-1">
          {switcher}
          <div className={`flex items-center gap-0.5 ${hoverReveal}`}>
            <MshTooltip label="Copy" side="top">
              <button type="button" onClick={copy} aria-label="Copy" className={miniButton}>
                {copied ? <CheckIcon size={18} /> : <CopyIcon size={14} />}
              </button>
            </MshTooltip>
            {onEdit && (
              <MshTooltip label="Edit" side="top">
                <button type="button" onClick={onEdit} aria-label="Edit" className={miniButton}>
                  <EditIcon size={16} />
                </button>
              </MshTooltip>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="group flex w-full min-w-0 flex-col">
      <div className="chat-font prose-chat max-w-full break-words">
        {/* react-markdown does not render raw HTML, so model output cannot inject markup. */}
        <Markdown
          remarkPlugins={[remarkGfm]}
          components={{
            pre: CodeBlock,
            table: ({ children }) => (
              <div className="table-wrap">
                <table>{children}</table>
              </div>
            ),
          }}
        >
          {content}
        </Markdown>
      </div>
      <div className="mt-2 flex items-center gap-1">
        {switcher}
        <div className={`flex items-center gap-1 ${persistActions ? "opacity-100" : hoverReveal}`}>
          <MshTooltip label="Copy" side="top">
            <button type="button" onClick={copy} aria-label="Copy" className={actionButton}>
              {copied ? <CheckIcon size={18} /> : <CopyIcon size={18} />}
            </button>
          </MshTooltip>
          {onRegenerate && (
            <MshTooltip label="Regenerate" side="top">
              <button
                type="button"
                onClick={onRegenerate}
                aria-label="Regenerate"
                className={actionButton}
              >
                <ResetIcon size={18} />
              </button>
            </MshTooltip>
          )}
        </div>
        {tokens?.output != null && (
          <span className="px-1 text-[12px] font-medium text-[var(--gray)]">
            {tokens.input ?? 0} in · {tokens.output} out
          </span>
        )}
      </div>
    </div>
  );
}
