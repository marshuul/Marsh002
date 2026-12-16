import type { AgentToolDefinition } from "../agent/types.js";
import { DEFERRED_SKILLS, READY_TOOL_NAMES } from "./toolSkills.js";

const nullableString = { type: ["string", "null"] } as const;

const definitions: AgentToolDefinition[] = [
  {
    type: "function",
    name: "create_diagram",
    strict: true,
    description:
      "Render requested diagrams, relationships or processes as an inline UI. Use this tool instead of fenced Mermaid. Valid Mermaid only; no links, HTML or directives.",
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["code"],
      properties: { code: { type: "string", maxLength: 12000 } },
    },
  },
  {
    type: "function",
    name: "get_artifact",
    strict: true,
    description: "Read an earlier diagram when discussing its contents. IDs appear in history.",
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["artifactId"],
      properties: { artifactId: { type: "string" } },
    },
  },
  {
    type: "function",
    name: "ask_options",
    description:
      "Show compact clickable choices when the user needs to select between a few clear options.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["questions"],
      properties: {
        questions: {
          type: "array",
          minItems: 1,
          maxItems: 4,
          items: {
            type: "object",
            additionalProperties: false,
            required: ["question", "options", "recommended"],
            properties: {
              question: { type: "string" },
              options: { type: "array", minItems: 2, maxItems: 6, items: { type: "string" } },
              recommended: { type: ["integer", "null"], minimum: 0, maximum: 5 },
            },
          },
        },
      },
    },
  },
  {
    type: "function",
    name: "search_chat_history",
    description:
      "Search the user's past conversations. Use only for a different or past conversation, never for messages already present in the current conversation.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["query", "maximumResults"],
      properties: {
        query: { type: "string" },
        maximumResults: { type: "integer", minimum: 1, maximum: 5 },
      },
    },
  },
  {
    type: "function",
    name: "save_memory",
    description:
      "Save one durable fact the user explicitly asked you to remember. Never save secrets, passwords, payment data, health data, or inferred sensitive traits.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["text"],
      properties: { text: { type: "string" } },
    },
  },
  {
    type: "function",
    name: "get_current_datetime",
    description:
      "Get the current date and time when the answer depends on the current date or time.",
    strict: true,
    parameters: { type: "object", additionalProperties: false, required: [], properties: {} },
  },
];

// The optional sentence becomes an ordinary Markdown part, never a card header.
export const VISIBLE_ARTIFACT_TOOLS = new Set(["create_diagram", "ask_options"]);
export const TERMINAL_ARTIFACT_TOOLS = VISIBLE_ARTIFACT_TOOLS;
for (const definition of definitions) {
  if (!VISIBLE_ARTIFACT_TOOLS.has(definition.name)) continue;
  const canFinish = TERMINAL_ARTIFACT_TOOLS.has(definition.name);
  definition.parameters = {
    ...definition.parameters,
    required: [
      "message",
      ...(definition.parameters.required as string[]),
      ...(canFinish ? ["afterMessage", "continueResponse"] : []),
    ],
    properties: {
      message: {
        ...nullableString,
        description:
          "Brief Markdown introduction in the user's language; null if already introduced in prose. Never claim results.",
      },
      ...(definition.parameters.properties as Record<string, unknown>),
      ...(canFinish
        ? {
            afterMessage: {
              ...nullableString,
              description:
                "Optional useful Markdown shown immediately AFTER the successful UI, max 500 characters. Include requested closing commentary here; null when none is needed. Do not answer choices or duplicate the UI.",
            },
            continueResponse: {
              type: "boolean",
              description:
                "Prefer false for a self-contained tool request, putting short closing prose in afterMessage. True only for unresolved work beyond this UI and afterMessage, such as other tools or longer explanations. Never request another round just for an acknowledgment or offer.",
            },
          }
        : {}),
    },
  };
}

export function getAgentToolDefinitions(includeConversationTitle = false): AgentToolDefinition[] {
  const allowed = [...definitions];
  const skillIds = DEFERRED_SKILLS.filter((skill) =>
    skill.toolNames.some((name) => allowed.some((tool) => tool.name === name)),
  ).map((skill) => skill.id);
  if (skillIds.length)
    allowed.push({
      type: "function",
      name: "load_skills",
      strict: true,
      description:
        "Load optional capabilities from the catalog, then continue the user's original request with their tools. Load related skills together. This only enables tools; it performs no user action.",
      parameters: {
        type: "object",
        additionalProperties: false,
        required: ["skills"],
        properties: {
          skills: {
            type: "array",
            minItems: 1,
            maxItems: skillIds.length,
            items: { type: "string", enum: skillIds },
          },
        },
      },
    });
  if (!includeConversationTitle) return allowed;
  return allowed.map((definition) => ({
    ...definition,
    parameters: {
      ...definition.parameters,
      required: ["conversationTitle", ...(definition.parameters.required as string[])],
      properties: {
        conversationTitle: {
          type: "string",
          maxLength: 80,
          description:
            "Natural 4-9 word summary of the first user message's topic and goal, in their language. No greeting or copied request.",
        },
        ...(definition.parameters.properties as Record<string, unknown>),
      },
    },
  }));
}

/** Only compact capability summaries go into the default prompt. */
export function buildAgentToolAwareness(callableTools: readonly AgentToolDefinition[]): string {
  const allowed = getAgentToolDefinitions();
  const callableNames = new Set(callableTools.map((tool) => tool.name));
  const ready = allowed.filter(
    (tool) => READY_TOOL_NAMES.has(tool.name) && callableNames.has(tool.name),
  );
  return [
    "Capability catalog: math/LaTeX is always available in text.",
    `Ready tools: ${ready.map((tool) => tool.name).join(", ") || "none"}. Their schemas describe available actions.`,
    ...(callableNames.has("load_skills")
      ? [
          "Optional skills (call load_skills with IDs as needed):",
          ...DEFERRED_SKILLS.filter((skill) =>
            skill.toolNames.some(
              (name) => allowed.some((tool) => tool.name === name) && !callableNames.has(name),
            ),
          ).map((skill) => `- ${skill.id}: ${skill.summary}`),
        ]
      : []),
    "Use only supplied tools. Never claim an action succeeded without execution evidence.",
  ].join("\n");
}

export function estimateToolDefinitionTokens(tools: AgentToolDefinition[]): number {
  return Math.ceil(Buffer.byteLength(JSON.stringify(tools), "utf8") / 4);
}

export function isRegisteredTool(name: string): boolean {
  return getAgentToolDefinitions().some((definition) => definition.name === name);
}
