import type { ThinkingLevel } from "@marsh002/core";
import { useNavigate } from "react-router-dom";
import { MshDropdown, type MshDropdownItem } from "../../../../components/ui/MshDropdown";
import { useAuth } from "../../../../contexts/AuthContext";
import { useModelMenu } from "../../../../hooks/useModelMenu";
import { useTranslation } from "../../../../lib/i18n";
import { effortLevels, prettyModelName } from "../../../../lib/models";
import { settingsHref } from "../../../../lib/settingsHref";

const STYLES = {
  /** Below the message box. */
  footer: "h-[24px] rounded-[8px]",
  /** Inside the message box, shaped like the send button beside it. */
  composer:
    "h-[31px] rounded-[14px] @max-[700px]:h-[30px] @max-[700px]:rounded-full sm:max-w-[260px]",
};

/** One button for the model and its effort. */
export default function ModelButton({ variant }: { variant: keyof typeof STYLES }) {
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
          className={`outline-none max-w-full flex items-center gap-[6px] px-[8px] text-[14px] font-[600] transition-colors duration-150 ${STYLES[variant]} ${
            isOpen ? "bg-[var(--secondary-focus)]" : "hover:bg-[var(--secondary-hover)]"
          }`}
        >
          <span className="truncate text-[var(--black)]">{name}</span>
          {!demo && <span className="shrink-0 text-[var(--gray)] ms-[2px]">{effort}</span>}
        </button>
      )}
    />
  );
}
