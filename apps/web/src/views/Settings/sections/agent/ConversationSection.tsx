import { memo, useCallback, useMemo } from "react";
import { CheckIcon } from "../../../../assets/icons";
import Markdown from "../../../../components/ui/Markdown";
import {
  type ChatArabicFont,
  type ChatColorOption,
  type ChatFont,
  type ChatFontSize,
  useAgentAppearanceSettings,
} from "../../../../contexts/SettingsContext";
import {
  CHAT_FONT_ARABIC_FAMILY,
  CHAT_FONT_FAMILY,
  CHAT_MIXED_FONT_CLASS,
  resolveChatArabicFontClassName,
  resolveChatFontClassName,
} from "../../../../lib/chatFont";
import { useTranslation } from "../../../../lib/i18n";
import { SettingField } from "../../SettingField";
import ToggleBlock from "../../ToggleBlock";
import ThinkingWordsBlock from "./ThinkingWordsBlock";

const LATIN_PREVIEW_SENTENCE = "A little practice every single day goes a surprisingly long way.";
const ARABIC_PREVIEW_SENTENCE = "كل يوم قليل من القراءة يقرّبك خطوة من هدفك.";

const SIZE_PREVIEW_CONTENT =
  "## Crows\nCrows are among the most intelligent birds in the animal world. They recognize human faces, make small tools out of twigs, and remember for a long time who treated them well or badly. Some researchers compare their memory and cunning to those of the great apes.";

const SIZE_STEPS: readonly ChatFontSize[] = ["small", "normal", "big"];
const COLOR_OPTIONS: readonly ChatColorOption[] = ["default", "2", "3", "4"];

function ConversationSection() {
  const { t } = useTranslation();
  const { pendingAgentAppearanceSettings, setPendingAgentAppearanceSettings } =
    useAgentAppearanceSettings();
  const { chatFont, chatFontSize, chatLinkColor, chatSuggestionColor, chatArabicFont } =
    pendingAgentAppearanceSettings;

  const fontOptions = useMemo(
    () =>
      [
        {
          id: "normal" as const,
          label: t("settings.chatFontNormal", "Normal"),
        },
        {
          id: "playful" as const,
          label: t("settings.chatFontPlayful", "Playful"),
        },
        {
          id: "bookish" as const,
          label: t("settings.chatFontBookish", "Bookish"),
        },
        { id: "mono" as const, label: t("settings.chatFontMono", "Mono") },
        { id: "google" as const, label: "Google Sans" },
        { id: "outfit" as const, label: "Outfit" },
        { id: "dynapuff" as const, label: "DynaPuff" },
        { id: "grandstander" as const, label: "Grandstander" },
      ] as const,
    [t],
  );

  const sizeLabels: Record<ChatFontSize, string> = {
    small: t("settings.chatSizeSmall", "Small"),
    normal: t("settings.chatSizeNormal", "Normal"),
    big: t("settings.chatSizeBig", "Big"),
  };

  const arabicFontOptions = useMemo(
    () =>
      [
        {
          id: "tajawal" as const,
          label: t("settings.chatArabicFontTajawal", "Tajawal"),
        },
        {
          id: "amiri" as const,
          label: t("settings.chatArabicFontAmiri", "Amiri"),
        },
      ] as const,
    [t],
  );

  const onSelectFont = useCallback(
    (id: ChatFont) => setPendingAgentAppearanceSettings((prev) => ({ ...prev, chatFont: id })),
    [setPendingAgentAppearanceSettings],
  );

  const onSelectArabicFont = useCallback(
    (id: ChatArabicFont) =>
      setPendingAgentAppearanceSettings((prev) => ({
        ...prev,
        chatArabicFont: id,
      })),
    [setPendingAgentAppearanceSettings],
  );

  const onSelectLinkColor = useCallback(
    (id: ChatColorOption) =>
      setPendingAgentAppearanceSettings((prev) => ({
        ...prev,
        chatLinkColor: id,
      })),
    [setPendingAgentAppearanceSettings],
  );

  const onSelectSuggestionColor = useCallback(
    (id: ChatColorOption) =>
      setPendingAgentAppearanceSettings((prev) => ({
        ...prev,
        chatSuggestionColor: id,
      })),
    [setPendingAgentAppearanceSettings],
  );

  const colorOptionLabels: Record<ChatColorOption, string> = {
    default: t("settings.chatColorDefault", "Default"),
    "2": t("settings.chatColor2", "Color 2"),
    "3": t("settings.chatColor3", "Color 3"),
    "4": t("settings.chatColor4", "Color 4"),
  };

  const stepIndex = SIZE_STEPS.indexOf(chatFontSize);
  const stepPercent = (stepIndex / (SIZE_STEPS.length - 1)) * 100;

  const onSliderChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const idx = Number(e.target.value);
      const next = SIZE_STEPS[idx] ?? "normal";
      setPendingAgentAppearanceSettings((prev) => ({
        ...prev,
        chatFontSize: next,
      }));
    },
    [setPendingAgentAppearanceSettings],
  );

  const activeFontClassName = `${resolveChatFontClassName(chatFont)} ${resolveChatArabicFontClassName(chatArabicFont)} ${CHAT_MIXED_FONT_CLASS}`;

  return (
    <div className={`page w-full flex flex-col pt-2`}>
      <h2 className="text-[50px] font-[500] mb-[20px] text-[var(--primary)] leading-[50px] @max-[510px]:text-[40px] @max-[510px]:leading-[40px]">
        {t("settings.agentConversation", "Conversation")}
      </h2>

      <div className="w-full h-auto flex flex-col gap-y-[16px]">
        <SettingField id="agent-conversation-chat-font">
          <div className="w-full h-auto flex flex-col bg-[var(--solid)] border border-[var(--border)] rounded-[24px] p-[10px]">
            <div className="flex flex-col mx-[4px] mb-[14px]">
              <div className="flex items-center gap-[6px]">
                <label className="text-[12px] font-[500] text-[var(--gray)] whitespace-nowrap">
                  {t("settings.chatThreadFont", "Chat thread font")}
                </label>
              </div>
              <p
                className="text-[16px] text-[var(--black)] font-[500] whitespace-nowrap"
                style={{ fontFamily: CHAT_FONT_FAMILY[chatFont] }}
              >
                {fontOptions.find((o) => o.id === chatFont)?.label}
              </p>
            </div>

            <div className="flex flex-col gap-[8px]">
              {fontOptions.map((opt) => {
                const active = chatFont === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    dir="ltr"
                    onClick={() => onSelectFont(opt.id)}
                    aria-pressed={active}
                    className={`no-click-effect w-full h-auto flex items-start justify-between gap-[12px] rounded-[20px] border-2 p-[14px] text-left transition-colors duration-150 ease outline-none ${
                      active
                        ? "border-[var(--transparency)] bg-[var(--transparency)]"
                        : "border-[var(--focus)] bg-[var(--white)] hover:bg-[var(--shiny)]"
                    }`}
                  >
                    <div className="flex flex-col min-w-0 gap-[4px]">
                      <span className="text-[12px] font-[600] text-[var(--gray)]">{opt.label}</span>
                      <span
                        dir="ltr"
                        className="text-[20px] leading-[1.4] text-[var(--black)] truncate text-left"
                        style={{ fontFamily: CHAT_FONT_FAMILY[opt.id] }}
                      >
                        {LATIN_PREVIEW_SENTENCE}
                      </span>
                    </div>
                    <div
                      className={`shrink-0 w-[24px] h-[24px] rounded-[10px] border flex items-center justify-center transition-colors duration-150 ease ${
                        active
                          ? "bg-[var(--color)] border-[var(--color)]"
                          : "bg-[var(--hover)] border-[var(--secondary-hover)]"
                      }`}
                    >
                      {active && (
                        <CheckIcon
                          color="var(--white)"
                          width={17}
                          height={17}
                          className="mt-[1px]"
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="w-full border-b border-dashed border-[var(--secondary-focus)] my-[14px]" />

            <div className="flex flex-col mx-[4px] mb-[14px]">
              <div className="flex items-center gap-[6px]">
                <label className="text-[12px] font-[500] text-[var(--gray)] whitespace-nowrap">
                  {t("settings.chatArabicFont", "Arabic font")}
                </label>
              </div>
              <p className="text-[16px] text-[var(--black)] font-[500] whitespace-nowrap">
                {arabicFontOptions.find((o) => o.id === chatArabicFont)?.label}
              </p>
            </div>

            <div className="flex flex-col gap-[8px]">
              {arabicFontOptions.map((opt) => {
                const active = chatArabicFont === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    dir="rtl"
                    onClick={() => onSelectArabicFont(opt.id)}
                    aria-pressed={active}
                    className={`no-click-effect w-full h-auto flex items-start justify-between gap-[12px] rounded-[20px] border-2 p-[14px] text-right transition-colors duration-150 ease outline-none ${
                      active
                        ? "border-[var(--transparency)] bg-[var(--transparency)]"
                        : "border-[var(--border)] bg-[var(--white)] hover:bg-[var(--shiny)]"
                    }`}
                  >
                    <div className="flex flex-col min-w-0 gap-[4px]">
                      <span className="text-[12px] font-[600] text-[var(--gray)]">{opt.label}</span>
                      <span
                        dir="rtl"
                        className="text-[20px] leading-[1.7] text-[var(--black)] truncate text-right"
                        style={{ fontFamily: CHAT_FONT_ARABIC_FAMILY[opt.id] }}
                      >
                        {ARABIC_PREVIEW_SENTENCE}
                      </span>
                    </div>
                    <div
                      className={`shrink-0 w-[24px] h-[24px] rounded-[10px] border flex items-center justify-center transition-colors duration-150 ease ${
                        active
                          ? "bg-[var(--color)] border-[var(--color)]"
                          : "border-[var(--border)]"
                      }`}
                    >
                      {active && (
                        <CheckIcon
                          color="var(--white)"
                          width={17}
                          height={17}
                          className="mt-[1px]"
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </SettingField>

        <SettingField id="agent-conversation-chat-size">
          <div className="w-full h-auto flex flex-col bg-[var(--solid)] border border-[var(--border)] rounded-[24px] p-[10px]">
            <div className="flex flex-col mx-[4px] mb-[14px]">
              <div className="flex items-center gap-[6px]">
                <label className="text-[12px] font-[500] text-[var(--gray)] whitespace-nowrap">
                  {t("settings.chatThreadTextSize", "Chat thread text size")}
                </label>
              </div>
              <p className="text-[16px] text-[var(--black)] font-[500] whitespace-nowrap">
                {sizeLabels[chatFontSize]}
              </p>
              <p className="text-[12px] text-[var(--gray)] font-[500] mt-[2px]">
                {t(
                  "settings.chatThreadTextSizeHint",
                  "Makes everything {{assistant}} writes, and everything you type, a bit smaller or bigger, so it's easier on your eyes.",
                )}
              </p>
            </div>

            <div
              className={`${activeFontClassName} chat-text-${chatFontSize} mx-[4px] mb-[22px] px-[30px] pb-[24px] pt-[20px] rounded-[30px] bg-[var(--white)] border border-[var(--border)] overflow-hidden transition-[zoom] duration-150 ease`}
            >
              <Markdown
                content={SIZE_PREVIEW_CONTENT}
                className="[&>*:first-child]:!mt-0 [&>*:last-child]:!mb-0"
              />
            </div>

            <div dir="ltr" className={`flex flex-col mx-[4px] gap-[10px]`}>
              <div className="relative h-[8px]">
                {SIZE_STEPS.map((step, i) => (
                  <span
                    key={step}
                    className="absolute top-0 w-[2px] h-[8px] rounded-full bg-[var(--shot)]"
                    style={{
                      left:
                        i === 0
                          ? "15px"
                          : i === SIZE_STEPS.length - 1
                            ? "calc(100% - 15px)"
                            : "50%",
                      transform: "translateX(-50%)",
                    }}
                  />
                ))}
              </div>

              <div className="relative h-[16px] flex items-center">
                <div className="absolute inset-x-0 h-[6px] rounded-full bg-[var(--border)]" />
                <div
                  className="absolute h-[6px] rounded-full bg-[var(--color)]"
                  style={{ width: `${stepPercent}%` }}
                />
                <input
                  type="range"
                  min={0}
                  max={SIZE_STEPS.length - 1}
                  step={1}
                  value={stepIndex}
                  onChange={onSliderChange}
                  aria-label={t("settings.chatThreadTextSize", "Chat thread text size")}
                  className={`chat-size-slider relative z-10 w-full`}
                />
              </div>

              <div className="relative w-full h-[16px]">
                {SIZE_STEPS.map((step, i) => (
                  <span
                    key={step}
                    className={`absolute top-0 whitespace-nowrap text-[12px] font-[500] uppercase transition-colors duration-150 ease ${
                      step === chatFontSize ? "text-[var(--color)]" : "text-[var(--gray)]"
                    }`}
                    style={{
                      left:
                        i === 0
                          ? "15px"
                          : i === SIZE_STEPS.length - 1
                            ? "calc(100% - 15px)"
                            : "50%",
                      transform:
                        i === 0
                          ? "translateX(0)"
                          : i === SIZE_STEPS.length - 1
                            ? "translateX(-100%)"
                            : "translateX(-50%)",
                    }}
                  >
                    {sizeLabels[step]}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </SettingField>

        <ThinkingWordsBlock />

        <ToggleBlock
          id="agent-conversation-orb"
          options={[
            {
              label: t("settings.showOrb"),
              checked: pendingAgentAppearanceSettings.showOrb,
              onChange: (showOrb) =>
                setPendingAgentAppearanceSettings((current) => ({ ...current, showOrb })),
            },
          ]}
        />

        {/* Link & suggestion colors  -  4 swatches each, "Default" is the
            original theme-aware --link-color/--suggestion-color from
            index.css, "2"/"3"/"4" are the custom ones added alongside it */}
        <SettingField id="agent-conversation-chat-colors">
          <div className="w-full h-auto flex flex-col bg-[var(--solid)] border border-[var(--border)] rounded-[24px]">
            <div className="w-full h-auto items-start justify-between flex p-[10px]">
              <div className="flex flex-col mx-[4px]">
                <div className="flex items-center gap-[6px]">
                  <label
                    className="text-[12px] font-[500] text-[var(--gray)] whitespace-nowrap"
                    style={{ cursor: "inherit" }}
                  >
                    {t("settings.chatLinkColor", "Link color")}
                  </label>
                </div>
                <p className="text-[16px] text-[var(--black)] font-[500] whitespace-nowrap">
                  {colorOptionLabels[chatLinkColor]}
                </p>
              </div>
              <div className="grid grid-cols-4 gap-[10px] items-center mt-[10px]">
                {COLOR_OPTIONS.map((id) => {
                  const active = chatLinkColor === id;
                  const varName = id === "default" ? "--link-color" : `--link-color-${id}`;
                  return (
                    <button
                      key={id}
                      onClick={() => onSelectLinkColor(id)}
                      aria-label={colorOptionLabels[id]}
                      className={`w-[50px] h-[28px] rounded-[10px] transition-all duration-200 outline outline-[4px] outline-offset-0 outline-[color:color-mix(in_srgb,var(--swatch)_0%,transparent)] ${
                        active
                          ? "outline-[color:color-mix(in_srgb,var(--swatch)_55%,transparent)]"
                          : "hover:outline-[color:color-mix(in_srgb,var(--swatch)_55%,transparent)]"
                      }`}
                      style={
                        {
                          backgroundColor: `var(${varName})`,
                          "--swatch": `var(${varName})`,
                        } as React.CSSProperties
                      }
                    />
                  );
                })}
              </div>
            </div>

            <div className="w-full border-b border-dashed border-[var(--secondary-focus)]" />

            <div className="w-full h-auto items-start justify-between flex p-[10px]">
              <div className="flex flex-col mx-[4px]">
                <div className="flex items-center gap-[6px]">
                  <label
                    className="text-[12px] font-[500] text-[var(--gray)] whitespace-nowrap"
                    style={{ cursor: "inherit" }}
                  >
                    {t("settings.chatSuggestionColor", "Suggestion color")}
                  </label>
                </div>
                <p className="text-[16px] text-[var(--black)] font-[500] whitespace-nowrap">
                  {colorOptionLabels[chatSuggestionColor]}
                </p>
              </div>
              <div className="grid grid-cols-4 gap-[10px] items-center mt-[10px]">
                {COLOR_OPTIONS.map((id) => {
                  const active = chatSuggestionColor === id;
                  const varName =
                    id === "default" ? "--suggestion-color" : `--suggestion-color-${id}`;
                  return (
                    <button
                      key={id}
                      onClick={() => onSelectSuggestionColor(id)}
                      aria-label={colorOptionLabels[id]}
                      className={`w-[50px] h-[28px] rounded-[10px] transition-all duration-200 outline outline-[4px] outline-offset-0 outline-[color:color-mix(in_srgb,var(--swatch)_0%,transparent)] ${
                        active
                          ? "outline-[color:color-mix(in_srgb,var(--swatch)_55%,transparent)]"
                          : "hover:outline-[color:color-mix(in_srgb,var(--swatch)_55%,transparent)]"
                      }`}
                      style={
                        {
                          backgroundColor: `var(${varName})`,
                          "--swatch": `var(${varName})`,
                        } as React.CSSProperties
                      }
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </SettingField>
      </div>
    </div>
  );
}

export default memo(ConversationSection);
