import type { Root, RootContent } from "hast";
import { useCallback, useMemo, useState } from "react";
import type { Components } from "react-markdown";
import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import type { Options as RehypeKatexOptions } from "rehype-katex";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import type { PluggableList, Plugin } from "unified";
import { ReplyIcon } from "../../assets/icons";
import { shouldSkipExternalLinkConfirm } from "../../lib/externalLinkPrefs";
import CodeBlock from "./CodeBlock";
import ExternalLinkModal from "./ExternalLinkModal";
import MermaidDiagram from "./MermaidDiagram";
import "katex/dist/katex.min.css";

import "katex/contrib/mhchem";

interface MarkdownProps {
  content: string;
  className?: string;
  dir?: "ltr" | "rtl";

  streaming?: boolean;
  onSuggestionClick?: (text: string) => void;
}
const REHYPE_KATEX_OPTIONS: RehypeKatexOptions = {
  errorColor: "var(--error-text)",

  minRuleThickness: 0.06,
  macros: {
    "\\bacfrac": "\\mathchoice{\\dfrac{#1}{#2}}{\\dfrac{#1}{#2}}{\\frac{#1}{#2}}{\\frac{#1}{#2}}",
  },
};

const rehypeDisplayStyleFractions: Plugin<[], Root> = () => (tree: Root) => {
  const promote = (node: RootContent): void => {
    if (node.type === "text") {
      node.value = node.value.replace(/\\frac(?![a-zA-Z])/g, "\\bacfrac");
    } else if ("children" in node) {
      node.children.forEach(promote);
    }
  };
  const walk = (node: Root | RootContent): void => {
    if (
      node.type === "element" &&
      Array.isArray(node.properties.className) &&
      node.properties.className.includes("math-display")
    ) {
      promote(node);
      return;
    }
    if ("children" in node) {
      node.children.forEach(walk);
    }
  };
  walk(tree);
};

function normalizeDisplayMath(content: string): string {
  const segments = content.split(/(```[\s\S]*?```|`[^`\n]*`)/);
  for (let i = 0; i < segments.length; i += 2) {
    segments[i] = segments[i].replace(
      /\$\$([^\n]+?)\$\$/g,
      (_match, inner: string) => `$$\n${inner.trim()}\n$$`,
    );
  }
  return segments.join("");
}

function nodeToText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeToText).join("");
  if (
    node &&
    typeof node === "object" &&
    "props" in node &&
    node.props &&
    typeof node.props === "object" &&
    "children" in node.props
  ) {
    return nodeToText((node.props as { children?: React.ReactNode }).children);
  }
  return "";
}

const SUGGESTION_HREF = "suggest:";

function urlTransform(url: string): string {
  return url.startsWith(SUGGESTION_HREF) ? url : defaultUrlTransform(url);
}

function buildComponents(
  streaming: boolean,
  onLinkClick: (e: React.MouseEvent<HTMLAnchorElement>, href?: string) => void,
  onSuggestionClick?: (text: string) => void,
): Components {
  return {
    p: ({ children }) => (
      <p className="text-[17px] leading-[1.6] text-[var(--black)] font-[400] my-[8px]">
        {children}
      </p>
    ),
    h1: ({ children }) => (
      <h1 className="text-[26px] font-[600] text-[var(--primary)] mt-[22px] mb-[8px]">
        {children}
      </h1>
    ),
    h2: ({ children }) => (
      <h2 className="text-[22px] font-[600] text-[var(--primary)] mt-[34px] mb-[6px]">
        {children}
      </h2>
    ),
    h3: ({ children }) => (
      <h3 className="text-[18px] font-[600] text-[var(--primary)] mt-[34px] mb-[4px]">
        {children}
      </h3>
    ),
    ul: ({ children }) => (
      <ul className="list-disc ms-[20px] mb-[22px] text-[17px] pl-[20px] text-[var(--text)] space-y-[4px]">
        {children}
      </ul>
    ),
    ol: ({ children }) => (
      <ol className="list-decimal ms-[20px] mb-[22px] text-[17px] pl-[20px] text-[var(--text)] space-y-[4px]">
        {children}
      </ol>
    ),
    li: ({ children }) => <li className="leading-[1.6]">{children}</li>,
    a: ({ children, href }) => {
      if (href?.startsWith(SUGGESTION_HREF)) {
        return (
          <a
            href={SUGGESTION_HREF}
            onClick={(e) => {
              e.preventDefault();
              onSuggestionClick?.(nodeToText(children));
            }}
            className="outline-none inline-flex items-center gap-[6px] align-middle text-[var(--suggestion-color)] font-[600] cursor-pointer transition-opacity duration-200 ease hover:opacity-50"
          >
            <ReplyIcon width={26} height={26} className="shrink-0" />
            {children}
          </a>
        );
      }
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => onLinkClick(e, href)}
          className="outline-none text-[var(--link-color)] underline font-[600] transition-opacity duration-200 ease hover:opacity-60"
        >
          {children}
        </a>
      );
    },
    strong: ({ children }) => (
      <strong className="font-[700] text-[var(--primary)]">{children}</strong>
    ),
    blockquote: ({ children }) => (
      <blockquote className="relative ps-[16px] my-[8px] text-[var(--gray)] italic before:content-[''] before:absolute before:left-0 before:top-0 before:h-full before:w-[5px] before:bg-[var(--color)] before:rounded-full">
        {children}
      </blockquote>
    ),
    pre: ({ children }) => <>{children}</>,
    code: ({ className, children, ...rest }) => {
      const lang = /language-(\S+)/.exec(className || "")?.[1];
      const rawContent = String(children);
      const isBlock = /language-/.test(className || "") || rawContent.includes("\n");

      if (isBlock) {
        const code = rawContent.replace(/\n$/, "");
        if (lang === "mermaid" && !streaming) {
          return <MermaidDiagram code={code} />;
        }
        return <CodeBlock code={code} lang={lang} />;
      }

      return (
        <code
          className="px-[5px] py-[2px] rounded-[5px] bg-[var(--focus)] text-[var(--black)] text-[0.9em]"
          {...rest}
        >
          {children}
        </code>
      );
    },
    table: ({ children }) => (
      <div className="overflow-x-auto my-[10px]">
        <table className="w-full border-collapse text-[14px] text-[var(--text)] [&_thead]:bg-[var(--solid)]">
          {children}
        </table>
      </div>
    ),
    th: ({ children }) => (
      <th className="border border-[var(--border)] px-[8px] py-[5px] text-start font-[600] text-[var(--black)]">
        {children}
      </th>
    ),
    td: ({ children }) => (
      <td className="border border-[var(--border)] px-[8px] py-[5px]">{children}</td>
    ),
  };
}

export default function Markdown({
  content,
  className,
  dir,
  streaming = false,
  onSuggestionClick,
}: MarkdownProps) {
  const [pendingUrl, setPendingUrl] = useState<string | null>(null);

  const handleLinkClick = useCallback((e: React.MouseEvent<HTMLAnchorElement>, href?: string) => {
    if (!href || !/^https?:\/\//i.test(href)) return;
    if (shouldSkipExternalLinkConfirm()) return;
    e.preventDefault();
    setPendingUrl(href);
  }, []);

  const components = useMemo(
    () => buildComponents(streaming, handleLinkClick, onSuggestionClick),
    [streaming, handleLinkClick, onSuggestionClick],
  );
  const remarkPlugins = useMemo<PluggableList>(
    () => (streaming ? [remarkGfm] : [remarkGfm, remarkMath]),
    [streaming],
  );
  const rehypePlugins = useMemo<PluggableList>(
    () => (streaming ? [] : [rehypeDisplayStyleFractions, [rehypeKatex, REHYPE_KATEX_OPTIONS]]),
    [streaming],
  );
  const normalizedContent = useMemo(
    () => (streaming ? content : normalizeDisplayMath(content)),
    [content, streaming],
  );

  return (
    <div className={className} dir={dir}>
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        components={components}
        urlTransform={urlTransform}
      >
        {normalizedContent}
      </ReactMarkdown>
      <ExternalLinkModal url={pendingUrl} onClose={() => setPendingUrl(null)} />
    </div>
  );
}
