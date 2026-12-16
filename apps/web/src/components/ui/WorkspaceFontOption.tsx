import { memo } from "react";
import { CheckIcon } from "../../assets/icons";
import { useTranslation } from "../../lib/i18n";
import { WORKSPACE_FONT_FAMILY, type WorkspaceFont } from "../../lib/workspaceFont";

interface WorkspaceFontOptionProps {
  font: WorkspaceFont;
  active: boolean;
  onSelect: (font: WorkspaceFont) => void;
}

function WorkspaceFontOption({ font, active, onSelect }: WorkspaceFontOptionProps) {
  const { t } = useTranslation();
  const labels: Record<WorkspaceFont, string> = {
    reddit: t("settings.chatFontNormal"),
    playful: t("settings.chatFontPlayful"),
    bookish: t("settings.chatFontBookish"),
    mono: t("settings.chatFontMono"),
    google: "Google Sans",
    outfit: "Outfit",
    dynapuff: "DynaPuff",
    grandstander: "Grandstander",
  };
  return (
    <button
      type="button"
      dir="ltr"
      aria-label={labels[font]}
      aria-pressed={active}
      onClick={() => onSelect(font)}
      className={`no-click-effect outline-none w-full flex items-start justify-between gap-[12px] rounded-[20px] border-2 p-[14px] text-left transition-colors duration-150 ${active ? "border-[var(--transparency)] bg-[var(--transparency)]" : "border-[var(--focus)] bg-[var(--white)] hover:bg-[var(--shiny)] focus-visible:border-[var(--color)]"}`}
    >
      <div className="flex flex-col min-w-0 gap-[4px]">
        <div className="flex items-center flex-wrap gap-[6px]">
          <span className="text-[12px] font-[600] text-[var(--gray)]">{labels[font]}</span>
        </div>
        <span
          className="text-[20px] leading-[1.4] text-[var(--black)] truncate text-left"
          style={{ fontFamily: WORKSPACE_FONT_FAMILY[font] }}
        >
          {t("settings.fontPreview")}
        </span>
      </div>
      <span
        className={`shrink-0 w-[24px] h-[24px] rounded-[10px] border flex items-center justify-center transition-colors duration-150 ${active ? "bg-[var(--color)] border-[var(--color)]" : "bg-[var(--hover)] border-[var(--secondary-hover)]"}`}
      >
        {active && <CheckIcon color="var(--white)" width={17} height={17} className="mt-[1px]" />}
      </span>
    </button>
  );
}

export default memo(WorkspaceFontOption);
