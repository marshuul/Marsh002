import { createContext, useContext } from "react";

export interface AgentOutletCtx {
  onToast: () => void;
  scrollToMessageId: string | null;
  onScrollComplete: () => void;
  focusInputSignal: number;
  /** False when the chosen provider has no web search, so the toggle is hidden. */
  webSearchAvailable: boolean;
  webSearchEnabled: boolean;
  onToggleWebSearch: () => void;
}

export const AgentOutletContext = createContext<AgentOutletCtx>({
  onToast: () => {},
  scrollToMessageId: null,
  onScrollComplete: () => {},
  focusInputSignal: 0,
  webSearchAvailable: false,
  webSearchEnabled: false,
  onToggleWebSearch: () => {},
});

export const useAgentOutlet = () => useContext(AgentOutletContext);
