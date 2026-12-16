import { KeyRound } from "lucide-react";
import type { ReactNode } from "react";
import { AiIcon, BrushIcon, ChatsIcon, MemoryIcon, UsageIcon } from "../../assets/icons";
import AssistantSection from "./sections/AssistantSection";
import ConversationSection from "./sections/agent/ConversationSection";
import MemorySection from "./sections/agent/MemorySection";
import CustomizationSection from "./sections/CustomizationSection";
import ProviderSection from "./sections/ProviderSection";
import UsageSection from "./sections/UsageSection";

export interface SettingsPage {
  /** Also the last part of the address: /settings/<id>. */
  id: string;
  label: string;
  icon: ReactNode;
  content: ReactNode;
}

export interface SettingsGroup {
  /** Shown above the group. The first group has none. */
  label?: string;
  pages: readonly SettingsPage[];
}

const icon = { color: "var(--color)", width: 22, height: 22 };

/** Every settings page, in menu order. Both the side menu and the small-screen list use this. */
export const SETTINGS_GROUPS: readonly SettingsGroup[] = [
  {
    pages: [
      {
        id: "providers",
        label: "Providers",
        icon: <KeyRound {...icon} />,
        content: <ProviderSection />,
      },
      {
        id: "assistant",
        label: "Assistant",
        icon: <AiIcon {...icon} />,
        content: <AssistantSection />,
      },
      { id: "usage", label: "Usage", icon: <UsageIcon {...icon} />, content: <UsageSection /> },
      {
        id: "customization",
        label: "Themes & Colors",
        icon: <BrushIcon {...icon} />,
        content: <CustomizationSection />,
      },
    ],
  },
  {
    label: "Chat",
    pages: [
      {
        id: "conversation",
        label: "Conversation",
        icon: <ChatsIcon {...icon} />,
        content: <ConversationSection />,
      },
      { id: "memory", label: "Memory", icon: <MemoryIcon {...icon} />, content: <MemorySection /> },
    ],
  },
];

const PAGES = SETTINGS_GROUPS.flatMap((group) => group.pages);
export const DEFAULT_SETTINGS_PAGE = PAGES[0];

export const settingsHref = (id: string): string => `/settings/${id}`;

export function settingsPageFromPath(pathname: string): SettingsPage | null {
  const id = pathname.replace(/^\/settings\/?/, "").replace(/\/$/, "");
  return PAGES.find((page) => page.id === id) ?? null;
}
