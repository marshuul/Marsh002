type VisibilityListener = (visible: boolean) => void;

interface ObservedElement {
  intersecting: boolean;
  listeners: Set<VisibilityListener>;
}

const elements = new Map<Element, ObservedElement>();
let observer: IntersectionObserver | null = null;

function notify(element: Element, state: ObservedElement): void {
  const visible = state.intersecting && !document.hidden && element.isConnected;
  for (const listener of state.listeners) listener(visible);
}

function onVisibilityChange(): void {
  for (const [element, state] of elements) notify(element, state);
}

/** One observer for all consumers, including clipping by nested scroll areas. */
export function observeElementVisibility(
  element: Element,
  listener: VisibilityListener,
): () => void {
  if (!observer) {
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const state = elements.get(entry.target);
        if (!state) continue;
        state.intersecting =
          entry.isIntersecting &&
          entry.intersectionRect.width > 0 &&
          entry.intersectionRect.height > 0;
        notify(entry.target, state);
      }
    });
    document.addEventListener("visibilitychange", onVisibilityChange);
  }
  let state = elements.get(element);
  if (!state) {
    state = { intersecting: false, listeners: new Set() };
    elements.set(element, state);
    observer.observe(element);
  }
  state.listeners.add(listener);
  notify(element, state);
  return () => {
    state.listeners.delete(listener);
    if (state.listeners.size === 0) {
      observer?.unobserve(element);
      elements.delete(element);
    }
    if (elements.size === 0) {
      observer?.disconnect();
      observer = null;
      document.removeEventListener("visibilitychange", onVisibilityChange);
    }
  };
}
