import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { SadIcon } from "../../../../assets/icons";
import { MshModal } from "../../../../components/ui/MshModal";
import { useTranslation } from "../../../../lib/i18n";

interface DislikeFeedbackModalProps {
  isOpen: boolean;
  onSubmit: (categories: string[], comment: string) => void;
  onSkip: () => void;
  onClose: () => void;
}

const CATEGORIES = ["offensive", "not_factual", "no_instructions"] as const;
type Category = (typeof CATEGORIES)[number];

const CAT_KEY: Record<Category, string> = {
  offensive: "agent.catOffensive",
  not_factual: "agent.catNotFactual",
  no_instructions: "agent.catNoInstructions",
};

export default function DislikeFeedbackModal({
  isOpen,
  onSubmit,
  onSkip,
  onClose,
}: DislikeFeedbackModalProps) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<Category[]>([]);
  const [comment, setComment] = useState("");

  useEffect(() => {
    if (isOpen) {
      setSelected([]);
      setComment("");
    }
  }, [isOpen]);

  function toggleCategory(cat: Category) {
    setSelected((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]));
  }

  const canSubmit = selected.length > 0 || comment.trim().length > 0;

  if (typeof document === "undefined") return null;
  return createPortal(
    <MshModal
      isOpen={isOpen}
      onClose={onClose}
      title={t("agent.dislikeTitle")}
      maxWidth="max-w-[400px]"
      footer={
        <div className="flex items-center justify-end gap-[8px] px-[20px] pb-[20px]">
          <button
            onClick={onSkip}
            className="h-[30px] px-[8px] rounded-[10px] text-[14px] font-[600] bg-[var(--hover)] border border-[var(--focus)] text-[var(--black)] hover:bg-[var(--focus)] transition-colors"
          >
            {t("agent.dislikeSkip")}
          </button>
          <button
            onClick={() => canSubmit && onSubmit(selected, comment)}
            disabled={!canSubmit}
            className={[
              "h-[30px] px-[8px] rounded-[10px] text-[14px] font-[600] transition-colors",
              canSubmit
                ? "bg-[var(--color)] text-[var(--white)] hover:bg-[var(--color-shade)]"
                : "bg-[var(--focus)] text-[var(--gray)] cursor-not-allowed",
            ].join(" ")}
          >
            {t("agent.dislikeSubmit")}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-[20px]">
        <div className="flex flex-col gap-[6px]">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => toggleCategory(cat)}
              className={[
                "px-[8px] py-[6px] items-center justify-start flex gap-[8px] rounded-[10px] text-[13px] font-[500]",
                "border transition-all duration-150",
                selected.includes(cat)
                  ? "bg-[var(--color)] text-[var(--white)] border-[var(--color)]"
                  : "bg-[var(--hover)] text-[var(--black)] border-[var(--focus)] hover:bg-[var(--focus)]",
              ].join(" ")}
            >
              <SadIcon
                color={selected.includes(cat) ? "var(--white)" : "var(--color)"}
                width={18}
                height={18}
              />
              {t(CAT_KEY[cat])}
            </button>
          ))}
        </div>

        <div className="w-full flex flex-col gap-[8px]">
          <p className="text-[14px] text-[var(--black)] font-[500]">
            {t("agent.dislikeCommentPlaceholder")}
          </p>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={2}
            className="w-full bg-[var(--hover)] border border-[var(--focus)] rounded-[14px] px-[12px] py-[10px] text-[16px] text-[var(--black)] font-[500] placeholder:text-[var(--gray)] resize-none transition-all"
          />
        </div>
      </div>
    </MshModal>,
    document.body,
  );
}
