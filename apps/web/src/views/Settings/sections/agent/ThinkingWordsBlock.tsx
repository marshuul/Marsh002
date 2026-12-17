import { DEFAULT_THINKING_WORDS } from "@marsh002/core";
import { useRef, useState } from "react";
import { AddIcon, DeleteIcon, SparkIcon } from "../../../../assets/icons";
import { useAgentAppearanceSettings } from "../../../../contexts/SettingsContext";
import { useTranslation } from "../../../../lib/i18n";
import BlockLabel from "../../BlockLabel";
import { buttonClassName, inputClassName } from "../../fields";
import { SettingField } from "../../SettingField";

const MAX_WORDS = 20;
const MAX_LENGTH = 60;

interface Row {
  id: number;
  text: string;
}

const filled = (rows: Row[]) => rows.map((row) => row.text.trim()).filter(Boolean);

/** The phrases shown while the assistant thinks, each next to the way it will look in the chat. */
export default function ThinkingWordsBlock() {
  const { t } = useTranslation();
  const { pendingAgentAppearanceSettings, setPendingAgentAppearanceSettings } =
    useAgentAppearanceSettings();
  const nextId = useRef(0);
  const toRows = (words: readonly string[]): Row[] =>
    words.map((text) => {
      nextId.current += 1;
      return { id: nextId.current, text };
    });
  // Empty rows only live here. At least one word always stays saved.
  const [rows, setRows] = useState(() => toRows(pendingAgentAppearanceSettings.thinkingWords));
  const [newRow, setNewRow] = useState<number | null>(null);

  const update = (next: Row[]) => {
    setRows(next);
    const thinkingWords = filled(next);
    if (thinkingWords.length)
      setPendingAgentAppearanceSettings((current) => ({ ...current, thinkingWords }));
  };

  /** Leaving a field empty removes it, unless it is the last word. */
  const tidy = (row: Row) => {
    if (row.text.trim()) return;
    const others = rows.filter((other) => other.id !== row.id);
    setRows(filled(others).length ? others : toRows(pendingAgentAppearanceSettings.thinkingWords));
  };

  const add = () => {
    const [row] = toRows([""]);
    setNewRow(row.id);
    setRows([...rows, row]);
  };

  return (
    <SettingField id="agent-conversation-thinking-words">
      <div className="w-full flex flex-col gap-[14px] bg-[var(--solid)] border border-[var(--border)] rounded-[24px] p-[14px]">
        <div>
          <BlockLabel label={t("settings.thinkingWords")} hint={t("settings.thinkingWordsHint")} />
          <p className="text-[16px] font-[500] text-[var(--black)]">
            {filled(rows).length === 1 ? "1 phrase" : `${filled(rows).length} phrases`}
          </p>
        </div>

        <ul className="flex flex-col gap-[8px]">
          {rows.map((row) => (
            <li
              key={row.id}
              className="grid grid-cols-[minmax(0,1fr)_40px_minmax(0,1fr)] @max-[560px]:grid-cols-[minmax(0,1fr)_40px] items-center gap-[8px]"
            >
              <input
                aria-label={t("settings.thinkingWords")}
                autoFocus={row.id === newRow}
                maxLength={MAX_LENGTH}
                placeholder="Type a phrase"
                value={row.text}
                onChange={(event) =>
                  update(
                    rows.map((other) =>
                      other.id === row.id ? { ...other, text: event.target.value } : other,
                    ),
                  )
                }
                onBlur={() => tidy(row)}
                className={inputClassName}
              />
              <button
                type="button"
                aria-label={`Delete ${row.text.trim() || "empty phrase"}`}
                disabled={rows.length === 1}
                // Keeps the field from tidying itself away before the click lands.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => update(rows.filter((other) => other.id !== row.id))}
                className="w-[40px] h-[40px] flex items-center justify-center rounded-[14px] bg-[var(--error-background)] text-[var(--error-text)] outline-none hover:bg-[var(--error-shade)] transition-colors disabled:opacity-40 disabled:pointer-events-none"
              >
                <DeleteIcon width={24} height={24} color="var(--error-text)" />
              </button>
              <div
                aria-hidden="true"
                className="h-[40px] min-w-0 flex items-center gap-[8px] px-[6px] @max-[560px]:h-auto @max-[560px]:pb-[6px] @max-[560px]:col-span-2"
              >
                <span className="shrink-0 animate-[iconPulse_2.5s_ease-in-out_infinite] motion-reduce:animate-none">
                  <SparkIcon width={18} height={18} color="var(--gray)" />
                </span>
                <p className="shimmer-text text-[16px] font-[500] truncate">
                  {row.text.trim() || "…"}
                </p>
              </div>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap gap-[8px]">
          <button
            type="button"
            onClick={add}
            disabled={rows.length >= MAX_WORDS || rows.some((row) => !row.text.trim())}
            className={`${buttonClassName} flex items-center gap-[6px]`}
          >
            <AddIcon width={26} height={26} color="var(--black)" />
            Add More
          </button>
          {filled(rows).join("\n") !== DEFAULT_THINKING_WORDS.join("\n") && (
            <button
              type="button"
              onClick={() => update(toRows(DEFAULT_THINKING_WORDS))}
              className={buttonClassName}
            >
              Restore defaults
            </button>
          )}
        </div>
      </div>
    </SettingField>
  );
}
