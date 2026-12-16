import type { CustomColorSet, CustomColors } from "@marsh002/core";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import FilterPills from "../../../components/ui/FilterPills";
import { MshModal } from "../../../components/ui/MshModal";
import { type AppSettings, useAppSettings } from "../../../contexts/SettingsContext";
import { applyCustomColors, CUSTOM_PALETTE_ID, isHexColor } from "../../../lib/customColors";
import { applyColor, applyTheme } from "../../../lib/preferences";
import { inputClassName } from "../fields";

type Mode = keyof CustomColors;

const MODES: readonly { key: Mode; label: string }[] = [
  { key: "light", label: "Light" },
  { key: "dark", label: "Dark" },
];

const FIELDS: readonly { key: keyof CustomColorSet; label: string }[] = [
  { key: "accent", label: "Accent" },
  { key: "background", label: "Background" },
  { key: "panel", label: "Panels" },
  { key: "border", label: "Borders" },
  { key: "text", label: "Text" },
  { key: "muted", label: "Muted text" },
  { key: "link", label: "Links" },
  { key: "suggestion", label: "Suggestions" },
];

function applySaved({ theme, color, customColors, followAccent }: AppSettings): void {
  applyCustomColors(customColors);
  applyColor(color, followAccent);
  applyTheme(theme);
}

/** A hex code with its color picker inside. A half-typed code stays here until it is valid. */
function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-[6px] min-w-0">
      <p className="text-[14px] font-[500] text-[var(--black)]">{label}</p>
      <div className="relative">
        <input
          type="color"
          aria-label={`${label} color`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="color-input absolute left-[8px] top-[8px] w-[24px] h-[24px] rounded-[8px]"
        />
        <input
          aria-label={`${label} hex code`}
          spellCheck={false}
          maxLength={7}
          value={draft ?? value}
          onChange={(event) => {
            const typed = event.target.value.trim();
            const next = typed.startsWith("#") ? typed : `#${typed}`;
            setDraft(next);
            if (isHexColor(next)) onChange(next.toLowerCase());
          }}
          onBlur={() => setDraft(null)}
          className={`${inputClassName} !pl-[42px]`}
        />
      </div>
    </div>
  );
}

interface CustomThemeModalProps {
  isOpen: boolean;
  /** Where the editor starts each time it opens. */
  initialColors: CustomColors;
  initialMode: Mode;
  onClose: () => void;
  onSave: (colors: CustomColors) => void;
}

/** Edits a copy of the colors. The whole app previews them, and Cancel puts everything back. */
export default function CustomThemeModal({
  isOpen,
  initialColors,
  initialMode,
  onClose,
  onSave,
}: CustomThemeModalProps) {
  const { pendingSettings } = useAppSettings();
  const [colors, setColors] = useState(initialColors);
  const [mode, setMode] = useState<Mode>(initialMode);
  const savedRef = useRef(pendingSettings);

  useLayoutEffect(() => {
    savedRef.current = pendingSettings;
  }, [pendingSettings]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    setColors(initialColors);
    setMode(initialMode);
  }, [isOpen, initialColors, initialMode]);

  useEffect(() => {
    if (!isOpen) return;
    applyCustomColors(colors);
    applyColor(CUSTOM_PALETTE_ID, true);
    applyTheme(mode);
  }, [isOpen, colors, mode]);

  useEffect(() => {
    if (!isOpen) return;
    return () => applySaved(savedRef.current);
  }, [isOpen]);

  return (
    <MshModal
      isOpen={isOpen}
      onClose={onClose}
      title="Custom Theme"
      maxWidth="max-w-[440px]"
      footer={
        <div className="flex items-center justify-end gap-[8px] px-[20px] pb-[20px]">
          <button
            type="button"
            onClick={onClose}
            className="bg-[var(--hover)] border border-[var(--focus)] font-[600] text-[var(--black)] hover:bg-[var(--focus)] transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onSave(colors)}
            className="bg-[var(--color)] font-[600] text-[var(--white)] hover:bg-[var(--color-shade)] transition-colors"
          >
            Save Theme
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-[20px]">
        <FilterPills options={MODES} isActive={(key) => key === mode} onSelect={setMode} />
        <div className="grid grid-cols-2 gap-x-[12px] gap-y-[14px]">
          {FIELDS.map(({ key, label }) => (
            <ColorField
              key={`${mode}-${key}`}
              label={label}
              value={colors[mode][key]}
              onChange={(value) =>
                setColors((current) => ({
                  ...current,
                  [mode]: { ...current[mode], [key]: value },
                }))
              }
            />
          ))}
        </div>
      </div>
    </MshModal>
  );
}
