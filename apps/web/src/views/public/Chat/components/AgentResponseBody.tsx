import type { AgentResponsePart } from "@marsh002/core";
import type { CSSProperties } from "react";
import Markdown from "../../../../components/ui/Markdown";
import { chatBidiProps } from "../../../../lib/bidi";
import { useTranslation } from "../../../../lib/i18n";
import { getSkillPlayer } from "../../../../lib/skillComponents";
import { isOptionsSkillOutput } from "../lib/optionsAnswer";
import AgentWorkingStatus from "./AgentWorkingStatus";
import OptionsQuestionCard from "./OptionsQuestionCard";
import SkillShimmerStatus from "./SkillShimmerStatus";

const toolSkills: Record<string, string> = {
  ask_options: "options",
  search_chat_history: "chat_recall",
};
interface Props {
  parts: AgentResponsePart[];
  streaming?: boolean;
  readOnly?: boolean;
  answeredWith?: string;
  className?: string;
  style?: CSSProperties;
  onSuggestionClick?: (text: string) => void;
}
export default function AgentResponseBody({
  parts,
  streaming,
  readOnly,
  answeredWith,
  className,
  style,
  onSuggestionClick,
}: Props) {
  const { t } = useTranslation();
  // Text parts choose their own direction below. Keeping this wrapper LTR stops
  // the selected interface language from flipping older, mixed-language replies.
  return (
    <div
      className="flex flex-col gap-[12px] min-w-0 text-start [&_.katex]:[direction:ltr] [&_.katex]:[unicode-bidi:isolate] [&_code]:[direction:ltr] [&_code]:[unicode-bidi:isolate]"
      aria-busy={streaming || undefined}
      dir="ltr"
    >
      {parts.map((part, index) => {
        if (part.type === "text")
          return (
            <div key={part.id} className={className} style={style}>
              <Markdown
                content={part.text}
                dir={chatBidiProps(part.text).dir}
                streaming={streaming && index === parts.length - 1}
                onSuggestionClick={readOnly ? undefined : onSuggestionClick}
              />
            </div>
          );
        if (part.status === "running" && streaming)
          return <SkillShimmerStatus key={part.id} skillId={toolSkills[part.name] ?? part.name} />;
        if (part.status === "error")
          return (
            <p key={part.id} className="text-[13px] text-[var(--gray)] text-start">
              {t("agent.toolFailed")}
            </p>
          );
        if (!part.artifact) return null;
        const Player = getSkillPlayer(part.artifact.data);
        if (!Player) return null;
        if (
          isOptionsSkillOutput(part.artifact.data) &&
          !answeredWith &&
          !readOnly &&
          !streaming &&
          onSuggestionClick
        ) {
          return (
            <OptionsQuestionCard
              key={part.id}
              data={part.artifact.data}
              onComplete={onSuggestionClick}
              autoFocusFirstOption={false}
              inline
              onClose={() => undefined}
            />
          );
        }
        return <Player key={part.id} data={part.artifact.data} answeredWith={answeredWith} />;
      })}
      {streaming && <AgentWorkingStatus parts={parts} />}
    </div>
  );
}
