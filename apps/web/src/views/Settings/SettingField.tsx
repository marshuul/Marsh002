import type { ReactNode } from "react";

/** One settings card. `id` gives it a stable anchor to link to. */
export function SettingField({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div id={id} className="settings-field-cv">
      {children}
    </div>
  );
}
