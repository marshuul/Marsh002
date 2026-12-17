import { useNavigate } from "react-router-dom";
import { AddIcon, BottomIcon } from "../../../../assets/icons";
import ProviderLogo from "../../../../components/logo/ProviderLogo";
import { MshDropdown, type MshDropdownItem } from "../../../../components/ui/MshDropdown";
import { useAuth } from "../../../../contexts/AuthContext";
import { useModelItems } from "../../../../hooks/useModelItems";
import { useTranslation } from "../../../../lib/i18n";
import { type ConfigurableProvider, providerLabel } from "../../../../lib/providers";
import { settingsHref } from "../../../../lib/settingsHref";
import type { ProviderId } from "../../../../types/agent";

interface ModelPickerProps {
  /** Every provider that is ready to use. */
  available: ProviderId[];
  /** The model in use when none was chosen, such as Claude's default. */
  defaultModel: string;
  /** Beside a chat's name there is only room for the logo on small screens. */
  compact: boolean;
}

/** Shows the model in use and switches to any other, from any provider that is set up. */
export default function ModelPicker({ available, defaultModel, compact }: ModelPickerProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { providers } = useAuth().settings;
  const { load, itemsFor } = useModelItems();
  const current = providers.default;
  const demo = current === "echo";
  const model = demo ? "" : providers.models[current] || defaultModel;
  const label = demo ? t("models.demo") : (model.split("/").at(-1) ?? "") || providerLabel(current);

  const others = available.filter(
    (id): id is ConfigurableProvider => id !== current && id !== "echo",
  );
  const items: MshDropdownItem[] = [
    ...(demo ? [] : itemsFor(current)),
    ...(demo || !others.length ? [] : [{ key: "others", separator: true }]),
    ...others.map((id) => ({
      key: `provider-${id}`,
      label: providerLabel(id),
      icon: <ProviderLogo id={id} size={20} />,
      submenu: { items: itemsFor(id), searchable: true, maxHeight: 380 },
    })),
    ...(demo && !others.length ? [] : [{ key: "add", separator: true }]),
    {
      key: "connect",
      label: t("models.connect"),
      icon: <AddIcon width={18} height={18} color="var(--black)" />,
      onClick: () => navigate(settingsHref("providers")),
    },
  ];

  return (
    <MshDropdown
      title={t("models.title")}
      align="start"
      searchable={!demo}
      maxHeight={420}
      onOpenChange={(open) => {
        if (!open) return;
        if (!demo) load(current);
        for (const id of others) load(id);
      }}
      items={items}
      trigger={(isOpen) => (
        <button
          type="button"
          aria-label={`${t("models.title")}: ${label}`}
          className={`h-[32px] flex items-center gap-[6px] px-[8px] rounded-[12px] text-[var(--text)] transition-colors duration-150 ${
            isOpen ? "bg-[var(--secondary-focus)]" : "hover:bg-[var(--secondary-hover)]"
          }`}
        >
          <ProviderLogo id={current} size={18} />
          <span
            className={`text-[14px] font-[500] max-w-[220px] truncate ${compact ? "@max-[700px]:hidden" : ""}`}
          >
            {label}
          </span>
          <BottomIcon
            color="var(--text)"
            width={18}
            height={18}
            className={`shrink-0 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
          />
        </button>
      )}
    />
  );
}
