import { Fragment } from "react";
import Toggle from "../../components/ui/Toggle";
import { useTranslation } from "../../lib/i18n";
import { SettingField } from "./SettingField";

export interface ToggleOption {
  label: string;
  /** Only where the label can't say it all. */
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** A settings block of one or more switches, with a dashed line between them. */
export default function ToggleBlock({
  id,
  options,
  surfaceClassName = "bg-[var(--solid)]",
  surfaceBorderClassName = "border-[var(--border)]",
}: {
  id: string;
  options: readonly ToggleOption[];
  surfaceClassName?: string;
  surfaceBorderClassName?: string;
}) {
  const { t } = useTranslation();
  return (
    <SettingField id={id}>
      <div
        className={`w-full flex flex-col ${surfaceClassName} border ${surfaceBorderClassName} rounded-[18px]`}
      >
        {options.map(({ label, hint, checked, onChange }, index) => (
          <Fragment key={label}>
            {index > 0 && <div className="border-b border-dashed border-[var(--border)]" />}
            <div className="flex items-start justify-between gap-[20px] p-[10px]">
              <div className="flex flex-col min-w-0 mx-[4px]">
                <p className="text-[12px] font-[500] text-[var(--gray)]">{label}</p>
                <p className="text-[16px] font-[500] text-[var(--black)]">
                  {checked ? t("settings.enabled", "Enabled") : t("settings.disabled", "Disabled")}
                </p>
                {hint && <p className="text-[12px] font-[500] text-[var(--gray)]">{hint}</p>}
              </div>
              <Toggle
                checked={checked}
                onCheckedChange={onChange}
                aria-label={label}
                className="shrink-0 mt-[30px]"
              />
            </div>
          </Fragment>
        ))}
      </div>
    </SettingField>
  );
}
