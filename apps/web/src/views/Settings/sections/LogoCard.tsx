import { useRef } from "react";
import { AgentLogo } from "../../../components/logo/AgentLogo";
import { candyBarState } from "../../../components/ui/candyBar/candyBarState";
import { useAuth } from "../../../contexts/AuthContext";
import { importLogo, LOGO_FILE_TYPES, LOGO_RULES, LogoError } from "../../../lib/logoImport";
import { buttonClassName } from "../fields";

/** Replaces the ring everywhere the assistant shows up. */
export default function LogoCard() {
  const { settings, updateSettings } = useAuth();
  const { logo } = settings.assistant;
  const fileRef = useRef<HTMLInputElement>(null);

  const setLogo = (next: string | null) =>
    updateSettings((current) => ({
      ...current,
      assistant: { ...current.assistant, logo: next },
    }));

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      setLogo(await importLogo(file));
    } catch (error) {
      candyBarState.show({
        message:
          error instanceof LogoError ? error.message : "That picture couldn't be used as a logo.",
        duration: 5_000,
      });
    }
  };

  return (
    <div className="w-full flex items-center gap-[16px] @max-[560px]:flex-col @max-[560px]:items-start bg-[var(--solid)] border border-[var(--border)] rounded-[24px] p-[14px]">
      {/* As tall as the text beside it, so the space around it is the same on every side. */}
      <div className="shrink-0 self-stretch aspect-square min-h-[96px] @max-[560px]:self-start flex items-center justify-center rounded-[18px] bg-[var(--hover)] border border-[var(--focus)]">
        <AgentLogo className="w-[64px] h-[64px]" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[16px] font-[500] leading-[20px] text-[var(--black)]">Logo</p>
        <ul className="mt-[8px] flex flex-col gap-[2px] list-disc ps-[16px] text-[13px] font-[500] leading-[18px] text-[var(--gray)]">
          {LOGO_RULES.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </div>
      <div className="flex gap-[8px]">
        {logo && (
          <button type="button" onClick={() => setLogo(null)} className={buttonClassName}>
            Remove
          </button>
        )}
        <button type="button" onClick={() => fileRef.current?.click()} className={buttonClassName}>
          {logo ? "Replace" : "Choose a logo"}
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept={LOGO_FILE_TYPES}
        aria-label="Logo file"
        className="hidden"
        onChange={(event) => {
          void onFile(event.target.files?.[0]);
          // Lets the same file be chosen again after a correction.
          event.target.value = "";
        }}
      />
    </div>
  );
}
