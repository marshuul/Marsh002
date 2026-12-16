import type { AgentResponsePart } from "@marsh002/core";
import SkillShimmerStatus from "./SkillShimmerStatus";

/** Only an explicit provider continuation proves that more work is pending. */
export default function AgentWorkingStatus({ parts }: { parts: AgentResponsePart[] }) {
  const last = parts.at(-1);
  const hasRunningTool = parts.some((part) => part.type === "tool" && part.status === "running");
  if (hasRunningTool || last?.type !== "tool" || !last.awaitingResponse) return null;
  return <SkillShimmerStatus skillId="continuation" />;
}
