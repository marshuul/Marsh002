export type AgentNavigationRequest =
  | { uid: string; action: "send"; message: string }
  | { uid: string; action: "open-chat"; conversationId: string; messageId?: string };

let pending: AgentNavigationRequest | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export const agentNavigationState = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot: () => pending,
  getServerSnapshot: () => null,
  request(request: AgentNavigationRequest) {
    pending = { ...request };
    emit();
  },
  take(request: AgentNavigationRequest): boolean {
    if (pending !== request) return false;
    pending = null;
    emit();
    return true;
  },
};
