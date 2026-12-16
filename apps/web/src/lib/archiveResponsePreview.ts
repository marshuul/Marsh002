interface RenderedLine {
  top: number;
  bottom: number;
}

/** Counts visual text rows across Markdown blocks, including wrapped lists. */
export function getArchiveResponsePreviewHeight(
  content: HTMLElement,
  maxLines: number,
): number | null {
  const lineLimit = Math.max(1, Math.floor(maxLines));
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const rects: RenderedLine[] = [];
  let node = walker.nextNode();

  while (node) {
    if (
      node.textContent?.trim() &&
      !node.parentElement?.closest(".katex-mathml, .sr-only, [hidden]")
    ) {
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) {
        if (rect.width > 0 && rect.height > 0) {
          rects.push({ top: rect.top, bottom: rect.bottom });
        }
      }
    }
    node = walker.nextNode();
  }

  rects.sort((a, b) => a.top - b.top);
  const lines: RenderedLine[] = [];
  for (const rect of rects) {
    const previous = lines.at(-1);
    // Bold text, links and inline math can produce several rects on one row.
    const overlap = previous
      ? Math.min(previous.bottom, rect.bottom) - Math.max(previous.top, rect.top)
      : 0;
    if (
      previous &&
      overlap >= Math.min(previous.bottom - previous.top, rect.bottom - rect.top) / 2
    ) {
      previous.top = Math.min(previous.top, rect.top);
      previous.bottom = Math.max(previous.bottom, rect.bottom);
    } else {
      lines.push({ ...rect });
    }
  }

  if (lines.length <= lineLimit) return null;
  const bounds = content.getBoundingClientRect();
  const scale = content.offsetHeight ? bounds.height / content.offsetHeight : 1;
  // DOM rects include font zoom; max-height is in this wrapper's CSS pixels.
  return Math.ceil((lines[lineLimit - 1].bottom - bounds.top) / scale);
}
