import { createContext, useContext } from "react";

interface AgentLayoutCtx {
  closeAgentSidebar: () => void;
  agentSidebarCollapsed: boolean;
  setAgentSidebarCollapsed: (v: boolean | ((prev: boolean) => boolean)) => void;
  agentSidebarWidth: number;
  setAgentSidebarWidth: (v: number | ((prev: number) => number)) => void;
}

export const AgentLayoutContext = createContext<AgentLayoutCtx>({
  closeAgentSidebar: () => {},
  agentSidebarCollapsed: false,
  setAgentSidebarCollapsed: () => {},
  agentSidebarWidth: 240,
  setAgentSidebarWidth: () => {},
});

export const useAgentLayout = () => useContext(AgentLayoutContext);
