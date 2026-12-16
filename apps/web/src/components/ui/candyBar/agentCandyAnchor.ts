/** Shares the main-content anchor node (set by AgentLayout) with
 *  MshCandybarHost, so the chat page's candy bar stack can portal into it and
 *  stay centered over the chat area (excluding the sidebar) automatically,
 *  regardless of sidebar collapse/expand/hide state. */
type Listener = () => void;

let anchor: HTMLDivElement | null = null;
const listeners = new Set<Listener>();

export const agentCandyAnchorStore = {
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot(): HTMLDivElement | null {
    return anchor;
  },
  set(node: HTMLDivElement | null): void {
    if (anchor === node) return;
    anchor = node;
    listeners.forEach((listener) => listener());
  },
};
