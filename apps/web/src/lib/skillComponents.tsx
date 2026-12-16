import type { AgentResponsePart } from "@marsh002/core";
import type { ComponentType, ReactNode } from "react";
import DiagramPlayer from "../views/public/Chat/components/DiagramPlayer";
import HistoryResultsPlayer from "../views/public/Chat/components/HistoryResultsPlayer";
import MemorySavePlayer, {
  MemorySaveArchivePreview,
} from "../views/public/Chat/components/MemorySavePlayer";
import OptionsRecap from "../views/public/Chat/components/OptionsRecap";

interface SkillPlayerProps {
  data: unknown;
  /** The literal text of the user's reply to this message, when known (used by the "options" recap; ignored by other skills). */
  answeredWith?: string;
}

interface SkillPreviewProps {
  data: unknown;
}

/** Every skill that renders a visual, interactive card (as opposed to a context skill, which is text-only). Add a new skill here and it's wired into both the live chat and Archives. */
export const SKILL_PLAYERS: Record<string, ComponentType<SkillPlayerProps>> = {
  history_results: HistoryResultsPlayer,
  diagram: DiagramPlayer,
  memory_save: MemorySavePlayer,
  // Answered/read-only choices use a recap. Native unanswered choices render
  // inline through AgentResponseBody; legacy messages keep their composer UI.
  options: OptionsRecap,
};

const SKILL_ARCHIVE_PREVIEWS: Record<string, ComponentType<SkillPreviewProps>> = {
  history_results: HistoryResultsPlayer,
  diagram: DiagramPlayer,
  memory_save: MemorySaveArchivePreview,
  options: OptionsRecap,
};

function skillIdOf(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const id = (data as { skill?: unknown }).skill;
  return typeof id === "string" ? id : null;
}

/** Resolves the right player component for parsed skill JSON, or null if the skill id is unknown/malformed. */
export function getSkillPlayer(data: unknown): ComponentType<SkillPlayerProps> | null {
  const id = skillIdOf(data);
  return id ? (SKILL_PLAYERS[id] ?? null) : null;
}

/** Renders the archive-preview card for parsed skill JSON, or null if none applies (caller should fall back to plain text). */
export function renderSkillArchivePreview(data: unknown): ReactNode {
  const id = skillIdOf(data);
  if (!id) return null;
  const Preview = SKILL_ARCHIVE_PREVIEWS[id];
  return Preview ? <Preview data={data} /> : null;
}

/** The payload of a message's main tool artifact, if it has one ("options" wins over the rest). */
export function resolveSkillData(message: {
  parts?: AgentResponsePart[];
  skillData?: unknown;
}): unknown | undefined {
  const artifacts = (message.parts ?? []).flatMap((part) =>
    part.type === "tool" && part.artifact ? [part.artifact] : [],
  );
  return (
    (artifacts.find((artifact) => artifact.skillId === "options") ?? artifacts[0])?.data ??
    message.skillData
  );
}
