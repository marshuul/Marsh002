/** Available from the first round. Everything else loads on demand, which keeps ordinary requests small. */
export const READY_TOOL_NAMES: ReadonlySet<string> = new Set([
  "get_current_datetime",
  "save_memory",
  "search_chat_history",
]);

export interface DeferredSkill {
  id: string;
  summary: string;
  toolNames: readonly string[];
  instruction: string;
}

export const DEFERRED_SKILLS: readonly DeferredSkill[] = [
  {
    id: "artifacts",
    summary: "Create Mermaid diagrams or clickable choices; read earlier diagrams.",
    toolNames: ["create_diagram", "ask_options", "get_artifact"],
    instruction:
      "Create requested diagrams and clickable choices with the artifact tools. Briefly introduce a visible artifact once. Put short closing commentary in afterMessage. Set continueResponse=false when the artifact and closing commentary fulfill the request, true for remaining work. Never duplicate tool UIs or JSON in prose. Read existing artifact contents with get_artifact when needed. Options await the user's answer; never answer them yourself.",
  },
];
