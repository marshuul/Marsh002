import type { KeyboardEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { InfoIcon } from "../../../../assets/icons";
import { useTranslation } from "../../../../lib/i18n";
import { growTextarea, handleComposerKeyDown } from "../lib/textareaBehavior";

interface EditMessageComposerProps {
  initialValue: string;
  onCancel: () => void;
  onSave: (text: string) => void;
}

export default function EditMessageComposer({
  initialValue,
  onCancel,
  onSave,
}: EditMessageComposerProps) {
  const { t } = useTranslation();
  const [value, setValue] = useState(initialValue);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    const len = el.value.length;
    el.setSelectionRange(len, len);
    growTextarea(el);
  }, []);

  const grow = () => {
    const el = ref.current;
    if (el) growTextarea(el);
  };

  const save = () => {
    const trimmed = value.trim();
    if (!trimmed) return;
    onSave(trimmed);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      save();
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      onCancel();
      return;
    }
    handleComposerKeyDown(e, value, setValue, grow);
  };

  return (
    <div className="w-full rounded-[22px] bg-[var(--solid)] border border-[var(--border)] p-[10px] flex flex-col gap-[10px]">
      <textarea
        ref={ref}
        rows={1}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          grow();
        }}
        onKeyDown={onKeyDown}
        onPaste={() => requestAnimationFrame(grow)}
        className="w-full resize-none bg-[var(--hover)] border border-[var(--focus)] text-[16px] font-[500] text-[var(--primary)] leading-[20px] max-h-[200px] min-h-[40px] overscroll-contain rounded-[14px] px-[16px] py-[10px]"
      />
      <div className="flex items-end justify-between gap-[30px] pr-[2px] @max-[590px]:justify-end">
        <div className="flex-1 min-w-0 max-w-[440px] flex items-start gap-[8px] @max-[590px]:hidden">
          <InfoIcon width={20} height={20} color="var(--gray)" className="shrink-0 mt-[2px]" />
          <p className="text-[12px] font-[500] text-[var(--gray)] leading-[1.4]">
            {t(
              "agent.editBranchNotice",
              "Saving this makes a new version of your message. You can always switch back using the arrows below.",
            )}
          </p>
        </div>
        <div className="shrink-0 flex items-center gap-[6px]">
          <button
            type="button"
            onClick={onCancel}
            className="outline-none h-[32px] px-[12px] pb-[1px] rounded-[12px] text-[16px] font-[600] text-[var(--black)] bg-[var(--secondary-hover)] hover:bg-[var(--secondary-focus)] transition-colors duration-150 cursor-pointer"
          >
            {t("agent.editCancel", "Cancel")}
          </button>
          <button
            type="button"
            disabled={!value.trim()}
            onClick={save}
            className="outline-none h-[32px] px-[12px] rounded-[12px] text-[16px] font-[600] text-[var(--white)] bg-[var(--color)] hover:bg-[var(--color-shade)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150 cursor-pointer"
          >
            {t("agent.editSave", "Save")}
          </button>
        </div>
      </div>
    </div>
  );
}
