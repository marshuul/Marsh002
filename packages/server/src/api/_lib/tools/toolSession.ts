import type { AgentToolConfiguration, AgentToolResult } from "../agent/types.js";
import { getAgentToolDefinitions } from "./registry.js";
import { DEFERRED_SKILLS, READY_TOOL_NAMES } from "./toolSkills.js";

/** Server-owned, request-local activation. Nothing is loaded from client claims or history. */
export function createAgentToolSession(params: { includeConversationTitle?: boolean }) {
  const available = getAgentToolDefinitions(params.includeConversationTitle);
  const active = new Set(
    available
      .filter((tool) => READY_TOOL_NAMES.has(tool.name) || tool.name === "load_skills")
      .map((tool) => tool.name),
  );
  const loaded = new Set(
    DEFERRED_SKILLS.filter((skill) => skill.toolNames.some((name) => active.has(name))).map(
      (skill) => skill.id,
    ),
  );
  function invalid(message: string): never {
    const error = new Error(message);
    error.name = "AgentToolValidationError";
    throw error;
  }
  return {
    isActive: (name: string): boolean => active.has(name),
    getConfiguration: (): AgentToolConfiguration => ({
      tools: available.filter((tool) => active.has(tool.name)),
      additionalInstruction: DEFERRED_SKILLS.filter((skill) => loaded.has(skill.id))
        .map((skill) => skill.instruction)
        .join("\n"),
    }),
    load(value: unknown): AgentToolResult {
      if (
        !value ||
        typeof value !== "object" ||
        !("skills" in value) ||
        Object.keys(value).length !== 1 ||
        !Array.isArray(value.skills) ||
        !value.skills.every((id) => typeof id === "string")
      )
        invalid("skills must be a list of skill IDs.");
      const skills = [...new Set(value.skills as string[])];
      if (!skills.length) invalid("Select at least one optional skill.");
      const selected = skills.map((id) => {
        const skill = DEFERRED_SKILLS.find((candidate) => candidate.id === id);
        if (!skill || !skill.toolNames.some((name) => available.some((tool) => tool.name === name)))
          invalid("This skill is not authorized for this request.");
        return skill;
      });
      for (const skill of selected) {
        loaded.add(skill.id);
        for (const tool of available)
          if (skill.toolNames.includes(tool.name)) active.add(tool.name);
      }
      return {
        modelOutput: {
          loaded: skills,
          note: "The requested tools and instructions are now supplied. Continue the user's original task; loading did not perform the action.",
        },
      };
    },
  };
}

export type AgentToolSession = ReturnType<typeof createAgentToolSession>;
