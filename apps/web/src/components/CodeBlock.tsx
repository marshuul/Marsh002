import { isValidElement, type ReactNode, useState } from "react";
import { CheckIcon, CopyIcon } from "./Icons";
import { MshTooltip } from "./msh";

function textOf(node: ReactNode): string {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

/** Renders a fenced code block: a language header, a copy button and roomy padding. */
export function CodeBlock({ children }: { children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const child = Array.isArray(children) ? children[0] : children;
  const className = isValidElement<{ className?: string }>(child) ? child.props.className : "";
  const language = /language-([\w-]+)/.exec(className ?? "")?.[1];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(textOf(children).replace(/\n$/, ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <div className="relative my-[14px] rounded-[24px] border border-[var(--border)]">
      <div className="flex h-[50px] items-center justify-between rounded-t-[24px] bg-[var(--solid)] pr-4 pl-[18px]">
        <span className="text-[16px] font-semibold text-[var(--gray)] select-none">
          {language ?? "code"}
        </span>
        <MshTooltip label="Copy code" side="top">
          <button
            type="button"
            onClick={copy}
            aria-label="Copy code"
            className="flex size-[36px] items-center justify-center rounded-[12px] border border-[var(--focus)] bg-[var(--hover)] text-[var(--gray)] transition-colors duration-150 hover:bg-[var(--secondary-hover)]"
          >
            {copied ? <CheckIcon size={18} /> : <CopyIcon size={16} />}
          </button>
        </MshTooltip>
      </div>
      <div dir="ltr" className="overflow-x-auto rounded-b-[24px]">
        <pre className="m-0 inline-block min-w-full bg-[var(--solid)] px-5 py-6 text-[16px] leading-[1.7] whitespace-pre text-[var(--black)]">
          {children}
        </pre>
      </div>
    </div>
  );
}
