import { memo } from "react";
import WorkspaceFontOption from "../../../components/ui/WorkspaceFontOption";
import { useAppSettings } from "../../../contexts/SettingsContext";
import { useTranslation } from "../../../lib/i18n";
import { WORKSPACE_FONTS, type WorkspaceFont } from "../../../lib/workspaceFont";
import { SettingField } from "../SettingField";

interface WorkspaceFontFieldProps {
  surfaceClassName: string;
  surfaceBorderClassName: string;
}

function WorkspaceFontField({ surfaceClassName, surfaceBorderClassName }: WorkspaceFontFieldProps) {
  const { t } = useTranslation();
  const { pendingSettings, setPendingSettings } = useAppSettings();
  const { workspaceFont } = pendingSettings;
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
    <SettingField id="custom-workspace-font">
      <div
        className={`w-full flex flex-col ${surfaceClassName} border ${surfaceBorderClassName} rounded-[18px] p-[10px] rtl:text-right`}
      >
        <div className="flex flex-col mx-[4px] mb-[14px]">
          <div className="flex items-center flex-wrap gap-[6px]">
            <p className="text-[12px] font-[500] text-[var(--gray)]">
              {t("settings.workspaceFont")}
            </p>
          </div>
          <p className="text-[16px] font-[500] text-[var(--black)]">{labels[workspaceFont]}</p>
        </div>
        <div className="flex flex-col gap-[8px]">
          {WORKSPACE_FONTS.map((font) => {
            const active = workspaceFont === font;
            return (
              <WorkspaceFontOption
                key={font}
                font={font}
                active={active}
                onSelect={(next) =>
                  setPendingSettings((previous) => ({ ...previous, workspaceFont: next }))
                }
              />
            );
          })}
        </div>
      </div>
    </SettingField>
  );
}

export default memo(WorkspaceFontField);
