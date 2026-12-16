import type { CustomColorSet, CustomColors } from "@marsh002/core";
import { useState } from "react";
import { isHexColor } from "../../../lib/customColors";
import { buttonClassName, inputClassName } from "../fields";

type Mode = keyof CustomColors;

const FIELDS: { key: keyof CustomColorSet; label: string }[] = [
  { key: "accent", label: "Accent" },
  { key: "background", label: "Background" },
  { key: "panel", label: "Panels" },
  { key: "border", label: "Borders" },
  { key: "text", label: "Text" },
  { key: "muted", label: "Muted text" },
  { key: "link", label: "Links" },
  { key: "suggestion", label: "Suggestions" },
];

/** A color picker next to its hex code. A half-typed code stays here until it is valid. */
function ColorInput({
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
    <div className="flex flex-col gap-[4px] min-w-0">
      <span className="text-[12px] font-[500] text-[var(--gray)]">{label}</span>
      <div className="flex gap-[6px]">
        <input
          type="color"
          aria-label={`${label} color`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="color-input shrink-0 w-[40px] h-[40px] rounded-[12px]"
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
          className={inputClassName}
        />
      </div>
    </div>
  );
}

interface CustomColorsFieldProps {
  colors: CustomColors;
  isDark: boolean;
  onChange: (colors: CustomColors) => void;
}

export default function CustomColorsField({ colors, isDark, onChange }: CustomColorsFieldProps) {
  const [mode, setMode] = useState<Mode>(isDark ? "dark" : "light");
  const visibleMode: Mode = isDark ? "dark" : "light";

  return (
    <div className="flex flex-col gap-[12px] mx-[4px] mt-[16px]">
      <div className="flex flex-wrap items-center gap-[8px]">
        {(["light", "dark"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={mode === option}
            onClick={() => setMode(option)}
            className={`${buttonClassName} ${mode === option ? "!bg-[var(--transparency)]" : ""}`}
          >
            {option === "light" ? "Light colors" : "Dark colors"}
          </button>
        ))}
        {mode !== visibleMode && (
          <p className="text-[13px] text-[var(--gray)]">
            Switch to the {mode} theme above to see these.
          </p>
        )}
      </div>
      <div className="grid grid-cols-4 @max-[760px]:grid-cols-2 gap-[10px]">
        {FIELDS.map(({ key, label }) => (
          <ColorInput
            key={`${mode}-${key}`}
            label={label}
            value={colors[mode][key]}
            onChange={(value) => onChange({ ...colors, [mode]: { ...colors[mode], [key]: value } })}
          />
        ))}
      </div>
    </div>
  );
}
