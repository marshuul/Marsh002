import { createContext, useContext } from "react";
import type { ModelChoice } from "../types/agent";

export interface AgentOutletCtx {
  onToast: () => void;
  scrollToMessageId: string | null;
  onScrollComplete: () => void;
  focusInputSignal: number;
  selectedModel: ModelChoice;
  /** False when the chosen provider has no web search, so the toggle is hidden. */
  webSearchAvailable: boolean;
  webSearchEnabled: boolean;
  onSelectModel: (id: ModelChoice) => void;
  onToggleWebSearch: () => void;
}

export const AgentOutletContext = createContext<AgentOutletCtx>({
  onToast: () => {},
  scrollToMessageId: null,
  onScrollComplete: () => {},
  focusInputSignal: 0,
  selectedModel: "default",
  webSearchAvailable: false,
  webSearchEnabled: false,
  onSelectModel: () => {},
  onToggleWebSearch: () => {},
});

export const useAgentOutlet = () => useContext(AgentOutletContext);
