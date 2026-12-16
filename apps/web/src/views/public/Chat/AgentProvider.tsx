import type { ReactNode } from "react";
import BudgetModal from "../../../components/ui/BudgetModal";
import { AgentDataContext } from "./AgentDataContext";
import { useAgent } from "./useAgent";

export default function AgentProvider({ children }: { children: ReactNode }) {
  const agentData = useAgent();
  return (
    <AgentDataContext.Provider value={agentData}>
      {children}
      <BudgetModal isOpen={agentData.budgetModalOpen} onClose={agentData.closeBudgetModal} />
    </AgentDataContext.Provider>
  );
}
