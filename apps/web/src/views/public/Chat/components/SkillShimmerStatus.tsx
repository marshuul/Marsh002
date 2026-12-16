import { useEffect, useRef, useState } from "react";
import { SparkIcon } from "../../../../assets/icons";
import { useTranslation } from "../../../../lib/i18n";

const SKILL_PHASES: Record<string, string[]> = {
  options: [
    "agent.skill.options.phase1",
    "agent.skill.options.phase2",
    "agent.skill.options.phase3",
    "agent.skill.options.phase4",
  ],
  chat_recall: [
    "agent.skill.chat_recall.phase1",
    "agent.skill.chat_recall.phase2",
    "agent.skill.chat_recall.phase3",
    "agent.skill.chat_recall.phase4",
  ],
};

const PHASE_INTERVAL = 2500;

export default function SkillShimmerStatus({ skillId }: { skillId: string }) {
  const { t, i18n } = useTranslation();
  const phases = SKILL_PHASES[skillId] ?? [
    skillId === "continuation" ? "agent.stillWorking" : "agent.workingTool",
  ];
  const [phaseIndex, setPhaseIndex] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval>>(null);

  useEffect(() => {
    intervalRef.current = setInterval(() => {
      setPhaseIndex((i) => (i + 1) % phases.length);
    }, PHASE_INTERVAL);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [phases.length]);

  const phrase = t(phases[phaseIndex], phases[phaseIndex]);

  return (
    <div
      dir={i18n.language === "ar" ? "rtl" : undefined}
      role="status"
      className="flex items-center gap-[8px] py-[6px] rtl:text-right"
    >
      <span
        aria-hidden="true"
        className="w-[18px] shrink-0 animate-[iconPulse_2.5s_ease-in-out_infinite] motion-reduce:animate-none"
      >
        <SparkIcon className="w-[15px] h-[15px]" color="var(--gray)" />
      </span>
      <p
        key={phaseIndex}
        className="shimmer-text text-[16px] font-[500] transition-opacity duration-300 motion-reduce:!animate-none motion-reduce:transition-none"
      >
        {phrase}
      </p>
    </div>
  );
}
