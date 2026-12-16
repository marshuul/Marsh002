import { createContext, useContext } from "react";
import type { UseAgent } from "./useAgent";

export const AgentDataContext = createContext<UseAgent | null>(null);

export function useAgentData(): UseAgent {
  const ctx = useOptionalAgentData();
  if (!ctx) throw new Error("useAgentData must be used inside Layout");
  return ctx;
}

/**
 * Lets reusable chat UI render outside the authenticated chat layout without
 * enabling chat actions there (for example, the public homepage demo).
 */
export function useOptionalAgentData(): UseAgent | null {
  return useContext(AgentDataContext);
}
