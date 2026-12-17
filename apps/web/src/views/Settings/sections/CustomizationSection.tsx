import type { CustomColors } from "@marsh002/core";
import { MoonIcon, SunIcon, RefreshCw as SyncIcon } from "lucide-react";
import React, { memo, useCallback, useState } from "react";
import { EditIcon } from "../../../assets/icons";
import ColorSwatch from "../../../components/ui/ColorSwatch";
import ThemePreview from "../../../components/ui/ThemePreview";
import Toggle from "../../../components/ui/Toggle";
import { type AppSettings, useAppSettings } from "../../../contexts/SettingsContext";
import { useIsDark } from "../../../hooks/useIsDark";
import { ACCENT_PALETTES } from "../../../lib/accentPalettes";
import { CUSTOM_PALETTE_ID, colorsFromPalette, mixHex } from "../../../lib/customColors";
import { useTranslation } from "../../../lib/i18n";
import { SettingField } from "../SettingField";
import SettingsPageLayout from "../SettingsPageLayout";
import ToggleBlock from "../ToggleBlock";
import CustomThemeModal from "./CustomThemeModal";
import WorkspaceFontField from "./WorkspaceFontField";

export const COLORS = ACCENT_PALETTES;

export interface CustomizationSectionProps {
  showTitle?: boolean;
  surfaceClassName?: string;
  surfaceBorderClassName?: string;
  withTopPadding?: boolean;
}

function CustomizationSection({
  showTitle = true,
  surfaceClassName = "bg-[var(--solid)]",
  surfaceBorderClassName = "border-[var(--border)]",
  withTopPadding = true,
}: CustomizationSectionProps) {
  const { t } = useTranslation();
  const isDark = useIsDark();
  const { pendingSettings, setPendingSettings } = useAppSettings();
  const { theme, color, customColors, followAccent, sharpCorners } = pendingSettings;
  const customAccent = customColors?.[isDark ? "dark" : "light"].accent ?? "#808080";
  const onThemeChange = useCallback(
    (theme: AppSettings["theme"]) => setPendingSettings((prev) => ({ ...prev, theme })),
    [setPendingSettings],
  );
  const onColorChange = useCallback(
    (color: string) => setPendingSettings((prev) => ({ ...prev, color })),
    [setPendingSettings],
  );
  const [editor, setEditor] = useState<{ colors: CustomColors; mode: keyof CustomColors } | null>(
    null,
  );
  const [editorOpen, setEditorOpen] = useState(false);
  // The first time, a custom theme starts as a copy of the palette that is active.
  const openEditor = () => {
    setEditor({
      colors: customColors ?? colorsFromPalette(color),
      mode: isDark ? "dark" : "light",
    });
    setEditorOpen(true);
  };
  const saveCustomTheme = (colors: CustomColors) => {
    setPendingSettings((prev) => ({ ...prev, color: CUSTOM_PALETTE_ID, customColors: colors }));
    setEditorOpen(false);
  };
  const onFollowAccentChange = useCallback(
    (followAccent: boolean) => setPendingSettings((prev) => ({ ...prev, followAccent })),
    [setPendingSettings],
  );
  const onSharpCornersChange = useCallback(
    (sharpCorners: boolean) => setPendingSettings((prev) => ({ ...prev, sharpCorners })),
    [setPendingSettings],
  );

  const surface = { surfaceClassName, surfaceBorderClassName };
  const change = (patch: Partial<AppSettings>) =>
    setPendingSettings((prev) => ({ ...prev, ...patch }));

  const themeOptions = [
    {
      value: "system" as const,
      label: t("settings.themeSystemSync", "Sync with System"),
      icon: SyncIcon,
    },
    {
      value: "light" as const,
      label: t("settings.themeLightTheme", "Light Theme"),
      icon: SunIcon,
    },
    {
      value: "dark" as const,
      label: t("settings.themeDarkTheme", "Dark Theme"),
      icon: MoonIcon,
    },
  ];

  return (
    <SettingsPageLayout
      title={showTitle ? t("settings.customization", "Customizations") : undefined}
      withTopPadding={withTopPadding}
    >
      <div className="w-full flex flex-col gap-y-[8px]">
        <SettingField id="custom-appearance">
          <div
            className={`w-full h-auto flex flex-col ${surfaceClassName} border ${surfaceBorderClassName} rounded-[18px]`}
          >
            <div className="w-full h-auto items-start justify-between flex p-[10px]">
              <div className="flex flex-col mx-[4px]">
                <label className="text-[12px] font-[500] text-[var(--gray)] whitespace-nowrap">
                  {t("settings.theme", "Theme")}
                </label>
                <p className="text-[16px] text-[var(--black)] font-[500] whitespace-nowrap">
                  {themeOptions.find((o) => o.value === theme)?.label}
                </p>
              </div>
              <div className="flex gap-[10px] justify-end mt-[30px] @max-[1200px]:flex-col @[1024px]:flex @max-[720px]:flex-col">
                {themeOptions.map((opt) => {
                  const Icon = opt.icon;
                  const active = theme === opt.value;
                  return (
                    <div key={opt.value} className="flex flex-col gap-y-[6px]">
                      <button
                        onClick={() => onThemeChange(opt.value)}
                        className={`relative w-[150px] h-[80px] rounded-[10px] border p-[4px] overflow-hidden transition-all duration-200 ease outline-none ${active ? "border-[var(--shot)]" : "border-[var(--border)] hover:border-[var(--focus)] focus-visible:border-[var(--shot)]"} ${opt.value === "light" ? "bg-[#f3f3f3]" : "bg-[#1c1c1c]"}`}
                      >
                        <ThemePreview theme={opt.value} />
                      </button>
                      <div className="flex items-center gap-[6px]">
                        <Icon color="var(--black)" width={16} height={16} className="mt-[1px]" />
                        <p className="text-[12px] text-[var(--black)] font-[500]">{opt.label}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            {/* Divider */}
            <div className="w-full border-b border-dashed border-[var(--border)] mt-[10px]"></div>
            <div className="w-full h-auto items-start justify-between flex p-[10px]">
              <div className="flex flex-col mx-[4px]">
                <div className="flex items-center gap-[6px]">
                  <label className="text-[12px] font-[500] text-[var(--gray)] whitespace-nowrap">
                    {t("settings.followAccent", "Follow Color Accent")}
                  </label>
                </div>
                <p className="text-[16px] text-[var(--black)] font-[500] whitespace-nowrap">
                  {followAccent
                    ? t("settings.enabled", "Enabled")
                    : t("settings.disabled", "Disabled")}
                </p>
              </div>
              <Toggle
                checked={followAccent}
                onCheckedChange={onFollowAccentChange}
                aria-label={t("settings.followAccent", "Follow Color Accent")}
                className="mt-[30px]"
              />
            </div>
          </div>
        </SettingField>

        {/* Accent Color */}
        <SettingField id="custom-color">
          <div
            className={`w-full h-auto flex flex-col ${surfaceClassName} border ${surfaceBorderClassName} rounded-[18px] p-[10px]`}
          >
            <div className="flex items-start justify-between gap-[20px]">
              <div className="flex flex-col mx-[4px]">
                <div className="flex items-center gap-[6px]">
                  <label className="text-[12px] font-[500] text-[var(--gray)] whitespace-nowrap">
                    {t("settings.color", "Accent Color")}
                  </label>
                </div>
                <p className="text-[16px] text-[var(--black)] font-[500] capitalize whitespace-nowrap">
                  {COLORS.find((palette) => palette.id === color)?.name ?? "Custom"}
                </p>
              </div>
              <div className="flex flex-wrap justify-end gap-[6px] max-w-[462px] mt-[30px]">
                {COLORS.map((palette) => (
                  <ColorSwatch
                    key={palette.id}
                    label={palette.name}
                    base={palette.base}
                    shade={palette.shade}
                    active={color === palette.id}
                    onClick={() => onColorChange(palette.id)}
                  />
                ))}
                <ColorSwatch
                  label="Custom Theme"
                  base={customAccent}
                  shade={mixHex(customAccent, "#000000", 0.25)}
                  active={color === CUSTOM_PALETTE_ID}
                  onClick={openEditor}
                >
                  <EditIcon width={14} height={14} color="#fff" />
                </ColorSwatch>
              </div>
            </div>
          </div>
        </SettingField>

        <WorkspaceFontField
          surfaceClassName={surfaceClassName}
          surfaceBorderClassName={surfaceBorderClassName}
        />

        <ToggleBlock
          id="custom-floating-sidebar"
          {...surface}
          options={[
            {
              label: t("settings.floatingSidebar"),
              checked: pendingSettings.floatingSidebar,
              onChange: (floatingSidebar) => change({ floatingSidebar }),
            },
          ]}
        />
        <ToggleBlock
          id="custom-start-background"
          {...surface}
          options={[
            {
              label: t("settings.startBackground"),
              hint: t("settings.startBackgroundHint"),
              checked: pendingSettings.startBackground,
              onChange: (startBackground) => change({ startBackground }),
            },
          ]}
        />
        <ToggleBlock
          id="custom-glow"
          {...surface}
          options={[
            {
              label: t("settings.startGlow"),
              checked: pendingSettings.startGlow,
              onChange: (startGlow) => change({ startGlow }),
            },
            {
              label: t("settings.thinkingGlow"),
              checked: pendingSettings.thinkingGlow,
              onChange: (thinkingGlow) => change({ thinkingGlow }),
            },
          ]}
        />
        <ToggleBlock
          id="custom-start-suggestions"
          {...surface}
          options={[
            {
              label: t("settings.startSuggestions"),
              checked: pendingSettings.startSuggestions,
              onChange: (startSuggestions) => change({ startSuggestions }),
            },
          ]}
        />

        <SettingField id="custom-sharp-corners">
          <div
            className={`w-full h-auto items-start justify-between flex ${surfaceClassName} border ${surfaceBorderClassName} rounded-[18px] p-[10px]`}
          >
            <div className="flex flex-col mx-[4px]">
              <label className="text-[12px] font-[500] text-[var(--gray)] whitespace-nowrap">
                {t("settings.sharpCorners", "Sharp Corners (No Rounded Corners)")}
              </label>
              <p className="text-[16px] text-[var(--black)] font-[500] whitespace-nowrap">
                {sharpCorners
                  ? t("settings.enabled", "Enabled")
                  : t("settings.disabled", "Disabled")}
              </p>
            </div>
            <Toggle
              checked={sharpCorners}
              onCheckedChange={onSharpCornersChange}
              aria-label={t("settings.sharpCorners", "Sharp Corners (No Rounded Corners)")}
              className="mt-[30px]"
            />
          </div>
        </SettingField>
      </div>
      {editor && (
        <CustomThemeModal
          isOpen={editorOpen}
          initialColors={editor.colors}
          initialMode={editor.mode}
          onClose={() => setEditorOpen(false)}
          onSave={saveCustomTheme}
        />
      )}
    </SettingsPageLayout>
  );
}

export default memo(CustomizationSection);
