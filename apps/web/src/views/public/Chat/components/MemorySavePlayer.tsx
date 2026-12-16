import { detectDir } from "../../../../lib/bidi";
import { useTranslation } from "../../../../lib/i18n";
import type { MemorySaveSkillOutput } from "../../../../types/skill";

function isMemorySaveOutput(data: unknown): data is MemorySaveSkillOutput {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  return d.skill === "memory_save" && typeof d.text === "string";
}

/** Display-only: the server saves the fact before emitting this artifact. */
export default function MemorySavePlayer({ data }: { data: unknown }) {
  const { t, i18n } = useTranslation();
  if (!isMemorySaveOutput(data)) return null;

  const dir = detectDir(data.text);
  return (
    <section
      dir={dir}
      aria-label={t("agent.skill.memory_save.heading")}
      className={`rounded-[18px] border border-[var(--secondary-hover)] bg-[var(--solid)] p-[14px] text-[var(--primary)] ${dir === "rtl" ? "font-tajawal text-right" : ""}`}
    >
      <p
        dir={i18n.language === "ar" ? "rtl" : undefined}
        className="text-[12px] text-[var(--gray)] mb-[4px]"
      >
        {t("agent.skill.memory_save.heading")}
      </p>
      <p className="text-[15px]">{data.text}</p>
    </section>
  );
}

export function MemorySaveArchivePreview({ data }: { data: unknown }) {
  return <MemorySavePlayer data={data} />;
}
