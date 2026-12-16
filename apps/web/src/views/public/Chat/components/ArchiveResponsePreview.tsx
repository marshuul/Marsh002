import { type ReactNode, useId, useLayoutEffect, useRef, useState } from "react";
import { getArchiveResponsePreviewHeight } from "../../../../lib/archiveResponsePreview";
import { useTranslation } from "../../../../lib/i18n";

interface ArchiveResponsePreviewProps {
  children: ReactNode;
  maxLines?: number;
}

const FADE_HEIGHT = 64;

export default function ArchiveResponsePreview({
  children,
  maxLines = 21,
}: ArchiveResponsePreviewProps) {
  const { t } = useTranslation();
  const contentId = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [previewHeight, setPreviewHeight] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const collapsed = previewHeight !== null && !expanded;
  // A mask fades to the card beneath it even when its theme color is translucent.
  const fadeClassName = collapsed
    ? "[mask-image:linear-gradient(to_bottom,black_calc(100%_-_64px),transparent)] [-webkit-mask-image:linear-gradient(to_bottom,black_calc(100%_-_64px),transparent)]"
    : "";

  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    let frame = 0;
    const measure = () => {
      setPreviewHeight(getArchiveResponsePreviewHeight(content, maxLines));
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    measure();
    // Observe the full body, not the clipped viewport, so toggling cannot
    // change the line count. This also handles font zoom and viewport changes.
    const observer = new ResizeObserver(schedule);
    observer.observe(content);
    const mutations = new MutationObserver(schedule);
    mutations.observe(content, { childList: true, characterData: true, subtree: true });
    document.fonts.addEventListener("loadingdone", schedule);
    return () => {
      observer.disconnect();
      mutations.disconnect();
      document.fonts.removeEventListener("loadingdone", schedule);
      cancelAnimationFrame(frame);
    };
  }, [children, maxLines]);

  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!collapsed || previewHeight === null || !content) return;
    const viewport = content.parentElement;
    if (!viewport) return;
    viewport.scrollTop = 0;
    const cutoff = viewport.getBoundingClientRect().bottom - FADE_HEIGHT;
    const hiddenControls = new Map<HTMLElement, string | null>();
    for (const element of content.querySelectorAll<HTMLElement>(
      "a[href], button, input, select, textarea, [tabindex]",
    )) {
      if (element.getBoundingClientRect().bottom > cutoff) {
        hiddenControls.set(element, element.getAttribute("tabindex"));
        element.setAttribute("tabindex", "-1");
      }
    }
    return () => {
      for (const [element, tabIndex] of hiddenControls) {
        if (tabIndex === null) element.removeAttribute("tabindex");
        else element.setAttribute("tabindex", tabIndex);
      }
    };
  }, [children, collapsed, previewHeight]);

  function toggleExpanded() {
    setExpanded((current) => !current);
    if (expanded) {
      // Keep the toggle reachable after collapsing a very long response.
      requestAnimationFrame(() => {
        toggleRef.current?.scrollIntoView({ block: "nearest" });
      });
    }
  }

  return (
    <div className="min-w-0">
      <div
        id={contentId}
        className={`relative -mx-[8px] px-[8px] ${collapsed ? "overflow-hidden" : "overflow-visible"} ${fadeClassName}`}
        style={collapsed ? { maxHeight: previewHeight } : undefined}
      >
        <div ref={contentRef} className="flow-root min-w-0 [overflow-wrap:anywhere]">
          {children}
        </div>
      </div>
      {previewHeight !== null && (
        <div className="flex justify-center pt-[8px]">
          <button
            ref={toggleRef}
            type="button"
            aria-expanded={expanded}
            aria-controls={contentId}
            onClick={toggleExpanded}
            className="outline-none focus-visible:outline-none cursor-pointer rounded-[10px] bg-[var(--secondary-hover)] px-[12px] py-[5px] text-[13px] font-[600] text-[var(--black)] transition-colors duration-150 hover:bg-[var(--secondary-focus)] focus:bg-[var(--secondary-focus)]"
          >
            {t(expanded ? "agent.showLess" : "agent.showMore")}
          </button>
        </div>
      )}
    </div>
  );
}
