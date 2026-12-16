import { Check, CheckIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import CopyIcon from "../../assets/icons/copy/CopyIcon";
import DownloadIcon from "../../assets/icons/download/DownloadIcon";
import { getDownloadFilename, getLangDisplayName, highlightCode } from "../../lib/highlighter";
import { useTranslation } from "../../lib/i18n";
import MshTooltip from "./MshTooltip";

interface CodeBlockProps {
  code: string;
  lang?: string;
}

/** Button's own box (36px) + the reserved gap below it once fully scrolled. */
const BUTTON_SIZE = 36;
/** Resting position within the block — top-right corner (top-left in RTL). */
const CORNER_GAP = 16;
/** Once scrolling would push the button above this line, it pins here
 * instead of the viewport's absolute top — 76px clears AgentLayout's fixed
 * toolbar (60px desktop / 72px mobile, matching ChatThread's own
 * pt-[62px]/pt-[72px]) so the button sticks below the header, never behind
 * it. Only CodeBlock.tsx knows about this; nothing in the layout changes. */
const STICK_VIEWPORT_OFFSET = 76;
const BOTTOM_GAP = 16;
const RESERVE = BUTTON_SIZE + BOTTOM_GAP;

/** Walks up from `el` to find the actual scrolling ancestor (ChatThread's
 * own overflow-y-auto div, not window) — attaching directly to it beats
 * guessing that a window-level listener will somehow catch a nested
 * container's scroll. Falls back to null (caller then uses window) if
 * nothing scrollable is found before hitting <body>. */
function findScrollParent(el: HTMLElement): HTMLElement | null {
  let node = el.parentElement;
  while (node && node !== document.body) {
    const overflowY = getComputedStyle(node).overflowY;
    if (overflowY === "auto" || overflowY === "scroll") return node;
    node = node.parentElement;
  }
  return null;
}

export default function CodeBlock({ code, lang }: CodeBlockProps) {
  const { t } = useTranslation();
  const [html, setHtml] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const tokenRef = useRef(0);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    const token = ++tokenRef.current;
    highlightCode(code, lang).then((result) => {
      if (!cancelled && tokenRef.current === token) setHtml(result);
    });
    return () => {
      cancelled = true;
    };
  }, [code, lang]);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    const wrap = buttonWrapRef.current;
    if (!container || !wrap) return;

    const scrollParent = findScrollParent(container);
    const target: HTMLElement | Window = scrollParent ?? window;

    let ticking = false;
    function update() {
      ticking = false;
      const rect = container!.getBoundingClientRect();
      const naturalViewportPos = rect.top + CORNER_GAP;
      let top: number;
      if (naturalViewportPos >= STICK_VIEWPORT_OFFSET) {
        // Still in its natural resting spot — hasn't scrolled far enough
        // to need pinning below the header yet.
        top = CORNER_GAP;
      } else {
        const stuckRelative = STICK_VIEWPORT_OFFSET - rect.top;
        const maxRelative = rect.height - RESERVE;
        top = Math.min(stuckRelative, Math.max(maxRelative, CORNER_GAP));
      }
      wrap!.style.top = `${top}px`;
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    }

    update();
    target.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      target.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  function handleCopy() {
    navigator.clipboard
      .writeText(code)
      .then(() => {
        setCopied(true);
        if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
        copyTimeoutRef.current = setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  }

  function handleDownload() {
    const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = getDownloadFilename(lang);
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const langLabel = getLangDisplayName(lang) ?? t("agent.codePlainText", "Plain Text");

  return (
    <div
      ref={containerRef}
      className="agent-codeblock relative my-[14px] rounded-[24px] border border-[var(--border)]"
    >
      <div
        ref={buttonWrapRef}
        className="absolute z-[2] w-full flex justify-end pointer-events-none"
        style={{ top: CORNER_GAP }}
      >
        <div className="pointer-events-auto me-[16px] flex items-center gap-[6px]">
          <MshTooltip label={t("agent.actDownload")}>
            <button
              type="button"
              onClick={handleDownload}
              aria-label={t("agent.actDownload")}
              className="flex items-center justify-center w-[36px] h-[36px] rounded-[12px] border border-[var(--focus)] bg-[var(--hover)] text-[var(--gray)] hover:bg-[var(--secondary-hover)] transition-colors duration-150 cursor-pointer outline-none"
            >
              <DownloadIcon width={20} height={20} />
            </button>
          </MshTooltip>
          <MshTooltip label={copied ? t("common.copied") : t("agent.actCopy")}>
            <button
              type="button"
              onClick={handleCopy}
              aria-label={t("agent.actCopy")}
              className="flex items-center justify-center w-[36px] h-[36px] rounded-[12px] border border-[var(--focus)] bg-[var(--hover)] text-[var(--gray)] hover:bg-[var(--secondary-hover)] transition-colors duration-150 cursor-pointer outline-none"
            >
              {copied ? <CheckIcon width={23} height={23} /> : <CopyIcon width={20} height={20} />}
            </button>
          </MshTooltip>
        </div>
      </div>
      <div className="flex items-center h-[50px] px-[18px] rounded-t-[24px] bg-[var(--solid)]">
        <span
          className="text-[16px] font-[600] text-[var(--gray)] select-none"
          style={{ fontFamily: "var(--default-font)" }}
        >
          {langLabel}
        </span>
      </div>
      <div dir="ltr" className="overflow-x-auto rounded-b-[24px]">
        {html ? (
          <div dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <pre className="inline-block min-w-full m-0 px-[20px] py-[24px] text-[16px] leading-[1.7] text-[var(--black)] whitespace-pre bg-[var(--solid)]">
            <code>{code}</code>
          </pre>
        )}
      </div>
    </div>
  );
}
