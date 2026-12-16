import type { Message as MessageType } from "@marsh002/core";
import { type ReactNode, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CodeBlock } from "./CodeBlock";

interface Props {
  author: MessageType["role"];
  content: string;
  assistantName: string;
  tokens?: { input: number | null; output: number | null };
  /** Version switcher, shown under the message when it has siblings. */
  switcher?: ReactNode;
  onEdit?: () => void;
  onRegenerate?: () => void;
}

const action =
  "rounded px-1.5 py-0.5 text-xs text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100";

export function Message({
  author,
  content,
  assistantName,
  tokens,
  switcher,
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

  return (
    <div className={`group flex flex-col ${isUser ? "items-end" : "items-start"}`}>
      <div
        className={
          isUser
            ? "max-w-[85%] rounded-2xl bg-zinc-200 px-4 py-2 dark:bg-zinc-800"
            : "max-w-[85%] px-1"
        }
      >
        {!isUser && <div className="mb-1 text-xs font-medium text-zinc-500">{assistantName}</div>}
        <div className="prose-chat break-words">
          {/* react-markdown does not render raw HTML, so model output cannot inject markup. */}
          <Markdown remarkPlugins={[remarkGfm]} components={{ pre: CodeBlock }}>
            {content}
          </Markdown>
        </div>
      </div>
      <div className="mt-1 flex min-h-6 items-center gap-1 px-1">
        {switcher}
        {!isUser && tokens?.output != null && (
          <span className="text-xs text-zinc-500">
            {tokens.input ?? 0} in · {tokens.output} out tokens
          </span>
        )}
        <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <button type="button" onClick={copy} className={action}>
            {copied ? "Copied" : "Copy"}
          </button>
          {onEdit && (
            <button type="button" onClick={onEdit} className={action}>
              Edit
            </button>
          )}
          {onRegenerate && (
            <button type="button" onClick={onRegenerate} className={action}>
              Regenerate
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
