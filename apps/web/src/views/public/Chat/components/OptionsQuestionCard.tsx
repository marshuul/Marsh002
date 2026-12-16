import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { KeyboardEvent } from "react";
import { Fragment, memo, useEffect, useRef, useState } from "react";
import CloseIcon from "../../../../assets/icons/close/CloseIcon";
import EnterIcon from "../../../../assets/icons/enter/EnterIcon";
import MshTooltip from "../../../../components/ui/MshTooltip";
import { detectDir } from "../../../../lib/bidi";
import { useTranslation } from "../../../../lib/i18n";
import type { OptionsSkillOutput } from "../../../../types/skill";
import { buildCombinedAnswer } from "../lib/optionsAnswer";

interface OptionsQuestionCardProps {
  data: OptionsSkillOutput;
  onComplete: (combinedText: string) => void;
  onClose: () => void;
  closeDisabled?: boolean;
  closeDisabledTooltip?: string;
  autoFocusFirstOption?: boolean;
  inline?: boolean;
}

export default memo(function OptionsQuestionCard({
  data,
  onComplete,
  onClose,
  closeDisabled = false,
  closeDisabledTooltip,
  autoFocusFirstOption = true,
  inline = false,
}: OptionsQuestionCardProps) {
  const { t } = useTranslation();
  const reducedMotion = useReducedMotion();
  const dur = reducedMotion ? 0 : undefined;

  const questions = data.questions.slice(0, 4);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [customText, setCustomText] = useState("");
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const cardRef = useRef<HTMLDivElement>(null);

  const total = questions.length;
  const current = questions[index];

  useEffect(() => {
    if (autoFocusFirstOption) buttonRefs.current[0]?.focus();
  }, [autoFocusFirstOption, index]);

  useEffect(() => {
    const optionsCount = current?.options.slice(0, 6).length ?? 0;
    if (optionsCount === 0) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const active = document.activeElement as HTMLElement | null;
      if (inline && !cardRef.current?.contains(active)) return;
      const typingElsewhere =
        (active?.tagName === "INPUT" || active?.tagName === "TEXTAREA") &&
        !cardRef.current?.contains(active);
      if (typingElsewhere) return;
      e.preventDefault();
      const currentIndex = buttonRefs.current.findIndex((el) => el === active);
      const next =
        e.key === "ArrowDown"
          ? currentIndex === -1
            ? 0
            : (currentIndex + 1) % optionsCount
          : currentIndex === -1
            ? optionsCount - 1
            : (currentIndex - 1 + optionsCount) % optionsCount;
      buttonRefs.current[next]?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [index, current, inline]);

  if (!current) return null;

  const dir = detectDir(current.question);
  const options = current.options.slice(0, 6);

  const recordAnswer = (answer: string) => {
    const nextAnswers = [...answers, answer];
    if (index + 1 < total) {
      setAnswers(nextAnswers);
      setCustomText("");
      setIndex((i) => i + 1);
      return;
    }
    onComplete(
      buildCombinedAnswer(
        questions.map((q, i) => ({
          question: q.question,
          answer: nextAnswers[i],
        })),
      ),
    );
  };

  const submitCustom = () => {
    const trimmed = customText.trim();
    if (!trimmed) return;
    recordAnswer(trimmed);
  };

  const onCustomKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      submitCustom();
    }
  };

  return (
    <motion.div
      ref={cardRef}
      initial={{ opacity: 0, y: 14, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 10, scale: 0.97 }}
      transition={
        reducedMotion ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 32, mass: 0.9 }
      }
      className="w-full mb-[8px] rounded-[26px] border border-[var(--border)] bg-[var(--solid)] p-[16px] flex flex-col gap-[10px] overflow-hidden"
    >
      <div className="flex items-start justify-between gap-[10px] pb-[2px]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={index}
            dir={dir}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: dur ?? 0.15 }}
            className="text-[15px] font-[600] text-[var(--primary)] leading-[20px] pt-[4px]"
          >
            {current.question}
          </motion.p>
        </AnimatePresence>
        <div className="flex items-center gap-[10px] shrink-0">
          {total > 1 && (
            <div
              className="flex items-center gap-[5px]"
              aria-label={t("agent.skill.options.progress", "Question {{current}} of {{total}}", {
                current: index + 1,
                total,
              })}
            >
              {questions.map((_, i) => (
                <motion.span
                  key={i}
                  className="rounded-full"
                  style={{
                    background: i <= index ? "var(--color)" : "var(--focus)",
                  }}
                  animate={{
                    width: i === index ? 8 : 6,
                    height: i === index ? 8 : 6,
                    opacity: i === index ? 1 : i < index ? 0.7 : 0.5,
                  }}
                  transition={{ duration: dur ?? 0.2 }}
                />
              ))}
            </div>
          )}
          {!inline && (
            <MshTooltip
              label={closeDisabledTooltip}
              disabled={!closeDisabled}
              className={closeDisabled ? "cursor-not-allowed" : undefined}
            >
              <button
                type="button"
                onClick={onClose}
                disabled={closeDisabled}
                aria-label={t("common.close")}
                className="shrink-0 w-[30px] h-[30px] flex items-center justify-center outline-none hover:opacity-60 transition-opacity duration-200 ease mb-[2px] disabled:cursor-not-allowed"
              >
                <CloseIcon color="var(--gray)" width={24} height={24} />
              </button>
            </MshTooltip>
          )}
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={index}
          dir={dir}
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -16 }}
          transition={{ duration: dur ?? 0.2 }}
          className="flex flex-col gap-[10px]"
        >
          <div className="flex flex-col">
            {options.map((option, i) => {
              const isRecommended = i === current.recommended;
              return (
                <Fragment key={i}>
                  <motion.button
                    ref={(el) => {
                      buttonRefs.current[i] = el;
                    }}
                    type="button"
                    onClick={() => recordAnswer(option)}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: reducedMotion ? 0 : i * 0.05,
                      duration: dur ?? 0.2,
                    }}
                    whileTap={{ scale: 0.98 }}
                    className="group w-full flex items-center gap-[10px] rounded-[14px] px-[12px] py-[10px] text-start !outline-none transition-colors hover:bg-[var(--hover)] focus:bg-[var(--hover)]"
                  >
                    <div
                      className="shrink-0 w-[32px] h-[24px] bg-[var(--secondary-hover)] items-center justify-center flex rounded-[8px] text-[14px] text-[var(--primary)] font-[600] pe-[1px]"
                      style={{ fontFamily: "var(--jet-font)" }}
                    >
                      {i + 1}
                    </div>
                    <span className="flex-1 min-w-0 text-[14px] font-[500] text-[var(--primary)]">
                      {option}
                    </span>
                    <EnterIcon
                      width={22}
                      height={22}
                      className="shrink-0 text-[var(--gray)] opacity-0 group-focus:opacity-100 transition-opacity duration-200 ease"
                    />
                    {isRecommended && (
                      <span
                        className="shrink-0 text-[11px] font-[600] px-[8px] py-[2px] rounded-full"
                        style={{
                          color: "var(--success)",
                          background: "var(--success-background)",
                        }}
                      >
                        {t("agent.skill.options.recommended", "Recommended")}
                      </span>
                    )}
                  </motion.button>
                  {i < options.length - 1 && (
                    <div className="w-[80%] mx-auto mt-[2px] mb-[1px] border-b border-[var(--secondary-hover)]" />
                  )}
                </Fragment>
              );
            })}
          </div>

          <div className="flex items-center gap-[8px]">
            <input
              type="text"
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              onKeyDown={onCustomKeyDown}
              placeholder={t("agent.skill.options.somethingElse", "Something else…")}
              className="flex-1 min-w-0 h-[40px] px-[12px] rounded-[14px] bg-[var(--hover)] border border-[var(--focus)] text-[16px] font-[500] text-[var(--primary)] placeholder:text-[var(--gray)]"
            />
            <button
              type="button"
              onClick={() => recordAnswer(t("agent.skill.options.skipMessage", "Skip"))}
              className="shrink-0 h-[40px] px-[14px] rounded-[14px] bg-[var(--hover)] border border-[var(--focus)] outline-none text-[16px] font-[600] text-[var(--gray)] hover:bg-[var(--focus)] transition-colors"
            >
              {t("agent.skill.options.skipMessage", "Skip")}
            </button>
          </div>
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );
});
