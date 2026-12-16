import { type ReactNode, useState } from "react";
import AssistantSection from "./sections/AssistantSection";
import ConversationSection from "./sections/agent/ConversationSection";
import MemorySection from "./sections/agent/MemorySection";
import CustomizationSection from "./sections/CustomizationSection";
import ProviderSection from "./sections/ProviderSection";
import UsageSection from "./sections/UsageSection";

const SECTIONS: { id: string; label: string; render: () => ReactNode }[] = [
  { id: "providers", label: "Providers", render: () => <ProviderSection /> },
  { id: "assistant", label: "Assistant", render: () => <AssistantSection /> },
  { id: "usage", label: "Usage", render: () => <UsageSection /> },
  { id: "conversation", label: "Conversation", render: () => <ConversationSection /> },
  { id: "memory", label: "Memory", render: () => <MemorySection /> },
  { id: "customization", label: "Themes & Colors", render: () => <CustomizationSection /> },
];

export default function SettingsView() {
  const [active, setActive] = useState(SECTIONS[0].id);
  const section = SECTIONS.find((item) => item.id === active) ?? SECTIONS[0];
  return (
    <div className="page flex-1 flex flex-col min-h-0 overflow-hidden">
      <div
        role="tablist"
        aria-label="Settings"
        className="shrink-0 mt-[70px] px-[20px] flex flex-wrap gap-[6px] max-w-[940px] w-full mx-auto"
      >
        {SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={item.id === active}
            onClick={() => setActive(item.id)}
            className={`outline-none h-[32px] px-[12px] rounded-[12px] text-[15px] font-[500] border transition-colors ${
              item.id === active
                ? "bg-[var(--color)] border-[var(--color)] text-[var(--white)]"
                : "bg-[var(--hover)] border-[var(--focus)] text-[var(--black)] hover:bg-[var(--secondary-hover)]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto px-[20px] py-[24px]">
        <div
          key={section.id}
          role="tabpanel"
          aria-label={section.label}
          className="@container max-w-[900px] mx-auto pb-[40px]"
        >
          {section.render()}
        </div>
      </div>
    </div>
  );
}
