import { useEffect, useId, useRef, useState } from "react";
import CollapseIcon from "../../assets/icons/collapse/CollapseIcon";
import DownloadIcon from "../../assets/icons/download/DownloadIcon";
import ExpandIcon from "../../assets/icons/expand/ExpandIcon";
import { useIsDark } from "../../hooks/useIsDark";
import { useTranslation } from "../../lib/i18n";
import MshTooltip from "./MshTooltip";

interface MermaidDiagramProps {
  code: string;
}

let mermaidModulePromise: Promise<typeof import("mermaid")> | null = null;
function loadMermaid() {
  if (!mermaidModulePromise) mermaidModulePromise = import("mermaid");
  return mermaidModulePromise;
}

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/**
 * `themeVariables` alone can't set per-node corner radius or hand a node a
 * background/border independent of the flowchart's "primary" color role —
 * `themeCSS` is Mermaid's escape hatch for that: raw CSS appended after its
 * own generated stylesheet, so plain `var(--token)` references here resolve
 * live off the cascade (no getComputedStyle round-trip needed, unlike
 * `buildThemeVariables` below, whose values feed Mermaid's own JS color math
 * and so must already be concrete colors).
 */
const NODE_THEME_CSS = `
  .node rect {
    rx: 16px;
    ry: 16px;
    fill: var(--shiny);
    stroke: var(--secondary-focus);
  }
`;

function buildThemeVariables() {
  return {
    background: cssVar("--white"),
    mainBkg: cssVar("--solid"),
    primaryColor: cssVar("--solid"),
    primaryTextColor: cssVar("--black"),
    primaryBorderColor: cssVar("--color"),
    lineColor: cssVar("--gray"),
    secondaryColor: cssVar("--focus"),
    secondaryBorderColor: cssVar("--border"),
    tertiaryColor: cssVar("--white"),
    tertiaryBorderColor: cssVar("--border"),
    clusterBkg: cssVar("--solid"),
    clusterBorder: cssVar("--border"),
    edgeLabelBackground: cssVar("--white"),
    nodeTextColor: cssVar("--black"),
    textColor: cssVar("--black"),
    fontFamily: "inherit",
  };
}

function usePaletteTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const observer = new MutationObserver(() => setTick((t) => t + 1));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-color"],
    });
    return () => observer.disconnect();
  }, []);
  return tick;
}

const CAPPED_HEIGHT = 500;

const BUTTON_SIZE = 36;
const CORNER_GAP = 16;
const STICK_VIEWPORT_OFFSET = 76;
const BOTTOM_GAP = 16;
const RESERVE = BUTTON_SIZE + BOTTOM_GAP;

function findScrollParent(el: HTMLElement): HTMLElement | null {
  let node = el.parentElement;
  while (node && node !== document.body) {
    const overflowY = getComputedStyle(node).overflowY;
    if (overflowY === "auto" || overflowY === "scroll") return node;
    node = node.parentElement;
  }
  return null;
}

export default function MermaidDiagram({ code }: MermaidDiagramProps) {
  const { t } = useTranslation();
  const rawId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const isDark = useIsDark();
  const paletteTick = usePaletteTick();
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [compact, setCompact] = useState(false);
  const renderTokenRef = useRef(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    const token = ++renderTokenRef.current;
    setFailed(false);

    loadMermaid()
      .then(async (mod) => {
        const mermaid = mod.default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: "base",
          themeVariables: buildThemeVariables(),
          themeCSS: NODE_THEME_CSS,
          fontFamily: "inherit",
        });
        const { svg: rendered } = await mermaid.render(`mmd-${rawId}-${token}`, code);
        if (!cancelled && renderTokenRef.current === token) setSvg(rendered);
      })
      .catch(() => {
        if (!cancelled && renderTokenRef.current === token) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [code, isDark, paletteTick, rawId]);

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
  }, [svg, compact]);

  function handleDownload() {
    if (!svg) return;
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "diagram.svg";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  if (failed) {
    return (
      <pre className="bg-[var(--focus)] rounded-[10px] p-[12px] my-[10px] overflow-x-auto text-[13px] text-[var(--black)]">
        <code>{code}</code>
      </pre>
    );
  }

  if (!svg) {
    return (
      <div className="my-[14px] rounded-[24px] bg-[var(--focus)] px-[14px] py-[16px] text-[13px] text-[var(--gray)]">
        {t("agent.diagramLoading", "Rendering diagram…")}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative my-[14px] rounded-[24px] border border-[var(--border)] overflow-hidden bg-[var(--solid)]"
    >
      <div
        ref={buttonWrapRef}
        className="absolute z-[2] w-full flex justify-end pointer-events-none"
        style={{ top: CORNER_GAP }}
      >
        <div className="pointer-events-auto me-[16px] flex items-center gap-[6px]">
          <MshTooltip label={compact ? t("agent.expand") : t("agent.collapse")}>
            <button
              type="button"
              onClick={() => setCompact((c) => !c)}
              aria-label={compact ? t("agent.expand") : t("agent.collapse")}
              className="flex items-center justify-center w-[36px] h-[36px] rounded-[12px] border border-[var(--focus)] bg-[var(--hover)] text-[var(--gray)] hover:bg-[var(--secondary-hover)] transition-colors duration-150 cursor-pointer outline-none"
            >
              {compact ? (
                <ExpandIcon width={22} height={22} />
              ) : (
                <CollapseIcon width={24} height={24} />
              )}
            </button>
          </MshTooltip>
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
        </div>
      </div>
      <div className="flex items-center h-[50px] px-[18px]">
        <span
          className="text-[16px] font-[600] text-[var(--gray)] select-none"
          style={{ fontFamily: "var(--default-font)" }}
        >
          {t("agent.diagramLabel", "Diagram")}
        </span>
      </div>
      <div
        className="p-[20px] overflow-auto flex justify-center [&_svg]:max-w-full [&_svg]:h-auto"
        style={compact ? { maxHeight: CAPPED_HEIGHT } : undefined}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </div>
  );
}
