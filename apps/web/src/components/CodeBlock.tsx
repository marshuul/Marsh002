import { isValidElement, type ReactNode, useState } from "react";
import { CheckIcon, CopyIcon } from "./Icons";
import { iconButton } from "./ui";

function textOf(node: ReactNode): string {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

/** Renders a fenced code block with a language label and a copy button. */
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
    <div className="my-3 overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--solid)]">
      <div className="flex items-center justify-between border-b border-[var(--border)] py-1 pr-1.5 pl-3.5 text-[12px] font-semibold text-[var(--gray)]">
        <span>{language ?? "code"}</span>
        <button type="button" onClick={copy} aria-label="Copy code" className={iconButton}>
          {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
        </button>
      </div>
      <pre className="overflow-x-auto px-3.5 py-3 text-[14px] leading-[1.55]">{children}</pre>
    </div>
  );
}
