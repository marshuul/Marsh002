import type { ThinkingLevel } from "@marsh002/core";
import { useNavigate } from "react-router-dom";
import { MshDropdown, type MshDropdownItem } from "../../../../components/ui/MshDropdown";
import { useAuth } from "../../../../contexts/AuthContext";
import { useModelMenu } from "../../../../hooks/useModelMenu";
import { useTranslation } from "../../../../lib/i18n";
import { effortLevels, prettyModelName } from "../../../../lib/models";
import { settingsHref } from "../../../../lib/settingsHref";

/** Below the message box: the AI notice, and one button for the model and its effort. */
export default function ComposerFooter() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { settings, updateSettings } = useAuth();
  const { loadAll, topItems, otherItems, moreItems, currentModel } = useModelMenu();
  const demo = settings.providers.default === "echo";
  const levelName = (level: ThinkingLevel) => t(`effort.${level}`);
  const effort = levelName(settings.thinking);
  const name = demo
    ? t("models.demo")
    : currentModel
      ? prettyModelName(currentModel.id)
      : t("models.choose");

  const more = moreItems();
  const sections: MshDropdownItem[][] = [
    topItems(),
    otherItems(),
    demo
      ? []
      : [
          {
            key: "effort",
            label: t("effort.title"),
            badge: effort,
            submenu: {
              title: t("effort.title"),
              items: effortLevels(currentModel).map((level) => ({
                key: level,
                label: levelName(level),
                active: level === settings.thinking,
                onClick: () => updateSettings((now) => ({ ...now, thinking: level })),
              })),
            },
          },
        ],
    more.length
      ? [
          {
            key: "more",
            label: t("models.more"),
            submenu: {
              title: t("models.more"),
              items: more,
              searchable: true,
              maxHeight: 420,
              maxWidth: 340,
            },
          },
        ]
      : [
          {
            key: "connect",
            label: t("models.connect"),
            onClick: () => navigate(settingsHref("providers")),
          },
        ],
  ];
  const items = sections
    .filter((section) => section.length > 0)
    .flatMap((section, index) => [
      ...(index ? [{ key: `line ${index}`, separator: true }] : []),
      ...section,
    ]);

  return (
    <div className="flex items-center justify-between gap-[12px] mt-[6px] ps-[12px] pe-[4px] @max-[500px]:gap-[6px] @max-[500px]:px-0">
      <p className="shrink-0 text-[12px] font-[500] text-[var(--black)]">
        {t("agent.aiDisclaimer")}
      </p>
      <MshDropdown
        title={t("models.title")}
        align="end"
        triggerClassName="min-w-0"
        mobileSeparators={false}
        onOpenChange={(open) => open && loadAll()}
        items={items}
        trigger={(isOpen) => (
          <button
            type="button"
            aria-label={demo ? name : `${t("models.title")}: ${name}, ${effort}`}
            className={`outline-none h-[24px] max-w-full flex items-center gap-[6px] px-[8px] rounded-[8px] text-[14px] font-[600] transition-colors duration-150 ${
              isOpen ? "bg-[var(--secondary-focus)]" : "hover:bg-[var(--secondary-hover)]"
            }`}
          >
            <span className="truncate text-[var(--black)]">{name}</span>
            {!demo && <span className="shrink-0 text-[var(--gray)] ms-[2px]">{effort}</span>}
          </button>
        )}
      />
    </div>
  );
}
