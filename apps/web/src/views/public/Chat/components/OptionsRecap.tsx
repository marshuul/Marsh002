import { memo } from "react";
import { CheckIcon } from "../../../../assets/icons";
import { detectDir } from "../../../../lib/bidi";
import { useTranslation } from "../../../../lib/i18n";
import { isOptionsSkillOutput, parseCombinedAnswer } from "../lib/optionsAnswer";

interface OptionsRecapProps {
  data: unknown;
  answeredWith?: string;
}

export default memo(function OptionsRecap({ data, answeredWith }: OptionsRecapProps) {
  const { t, i18n } = useTranslation();
  if (!isOptionsSkillOutput(data)) return null;

  const questions = data.questions.slice(0, 4);
  const skipLabel = t("agent.skill.options.skipMessage", "Skip");
  const perQuestionAnswers = answeredWith
    ? parseCombinedAnswer(answeredWith, questions.length)
    : null;

  return (
    <div className="rounded-[28px] bg-[var(--solid)] border-[3px] border-[var(--secondary-hover)] p-[20px] flex flex-col gap-[16px] shadow-[4px_0_20px_var(--focus)]">
      {questions.map((q, qi) => {
        const dir = detectDir(q.question);
        const answer = perQuestionAnswers?.[qi];
        const wasSkipped = answer === skipLabel;
        const options = q.options.slice(0, 6);
        const matchedIndex = answer ? options.findIndex((o) => o === answer) : -1;
        const hasCustomReply = !!answer && !wasSkipped && matchedIndex === -1;

        return (
          <div key={qi} className="flex flex-col gap-[18px]" dir={dir}>
            <p className="text-[18px] font-[400] text-[var(--primary)] leading-[22px]">
              {questions.length > 1 ? `${qi + 1}. ` : ""}
              {q.question}
            </p>
            <div className="flex flex-col gap-[6px]">
              {options.map((option, i) => {
                const isRecommended = i === q.recommended;
                const isSelected = i === matchedIndex;
                return (
                  <div
                    key={i}
                    className={`w-full flex items-center gap-[10px] rounded-[14px] border ps-[9px] pe-[12px] py-[9px] text-[14px] font-[500] transition-colors ${
                      isSelected
                        ? "border-[var(--success-border)] bg-[var(--success-background)] text-[var(--success-text)]"
                        : "border-[var(--focus)] bg-[var(--hover)] text-[var(--primary)]"
                    }`}
                  >
                    <span
                      className="shrink-0 w-[32px] h-[24px] bg-[var(--secondary-hover)] items-center justify-center flex rounded-[8px] text-[14px] font-[600] pe-[1px]"
                      style={{ fontFamily: "var(--jet-font)" }}
                    >
                      {i + 1}
                    </span>
                    <span className="flex-1 min-w-0">{option}</span>
                    {isSelected && (
                      <CheckIcon
                        width={18}
                        height={18}
                        className="shrink-0 text-[var(--success-text)]"
                        aria-hidden="true"
                      />
                    )}
                    {isRecommended && !isSelected && (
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
                  </div>
                );
              })}
            </div>
            {wasSkipped && (
              <p className="text-[12px] font-[500] text-[var(--gray)]">
                {t("agent.skill.options.skipped", "Skipped")}
              </p>
            )}
            {hasCustomReply && (
              <p
                dir={i18n.language === "ar" ? "rtl" : undefined}
                className="text-[12px] font-[500] text-[var(--gray)] truncate"
              >
                {t("agent.skill.options.answeredCustom", 'Replied: "{{text}}"', {
                  text: answer,
                })}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
});
