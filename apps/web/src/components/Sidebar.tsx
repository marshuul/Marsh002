import type { Conversation } from "@marsh002/core";
import { useState } from "react";
import { NavLink } from "react-router";
import { ChatRowMenu } from "./ChatRowMenu";
import { AddIcon, GearIcon, SearchIcon } from "./Icons";
import { MshMarqueeText } from "./msh";
import { Orb } from "./Orb";

interface Props {
  conversations: Conversation[];
  search: string;
  onSearch: (value: string) => void;
  usageLine?: string | undefined;
  onNew: () => void;
  onRename: (conversation: Conversation) => void;
  onDelete: (conversation: Conversation) => void;
  onOpenSettings: () => void;
}

const row =
  "flex h-[36px] w-full items-center gap-2 rounded-[10px] px-2 text-[14px] font-medium text-[var(--primary)] transition-colors";

/** One chat in the list. Long titles scroll sideways while the row is hovered or focused. */
function ChatRow({
  conversation,
  onRename,
  onDelete,
}: {
  conversation: Conversation;
  onRename: Props["onRename"];
  onDelete: Props["onDelete"];
}) {
  const [active, setActive] = useState(false);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: tracks hover and focus within the row to drive the marquee
    <div
      className="group relative"
      onMouseEnter={() => setActive(true)}
      onMouseLeave={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
    >
      <NavLink
        to={`/c/${conversation.id}`}
        className={({ isActive }) =>
          `${row} pr-9 ${isActive ? "bg-[var(--secondary-hover)]" : "hover:bg-[var(--focus)]"}`
        }
      >
        <MshMarqueeText text={conversation.title} animate={active} />
      </NavLink>
      <div className="absolute top-1/2 right-1 -translate-y-1/2 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
        <ChatRowMenu conversation={conversation} onRename={onRename} onDelete={onDelete} />
      </div>
    </div>
  );
}

export function Sidebar({
  conversations,
  search,
  onSearch,
  usageLine,
  onNew,
  onRename,
  onDelete,
  onOpenSettings,
}: Props) {
  return (
    <aside className="flex h-full w-[268px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--solid)]">
      <div className="flex items-center gap-2.5 px-4 pt-4 pb-3">
        <Orb size={28} />
        <span className="truncate text-[17px] font-bold text-[var(--primary)]">Marsh002</span>
      </div>

      <div className="flex flex-col gap-1 px-2">
        <button type="button" onClick={onNew} className={`${row} hover:bg-[var(--focus)]`}>
          <AddIcon size={18} />
          New chat
        </button>
        <label className="flex h-[36px] items-center gap-2 rounded-[10px] border border-transparent bg-[var(--hover)] px-2 focus-within:border-[var(--secondary-focus)]">
          <SearchIcon size={16} className="shrink-0 text-[var(--gray)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search chats"
            aria-label="Search chats"
            className="min-w-0 flex-1 bg-transparent text-[14px] font-medium text-[var(--primary)] placeholder:text-[var(--gray)]"
          />
        </label>
      </div>

      <nav aria-label="Chats" className="mt-2 flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
        {conversations.length === 0 && search && (
          <p className="px-2 py-2 text-[14px] text-[var(--gray)]">No chats match.</p>
        )}
        {conversations.map((c) => (
          <ChatRow key={c.id} conversation={c} onRename={onRename} onDelete={onDelete} />
        ))}
      </nav>

      <div className="border-t border-[var(--border)] p-2">
        {usageLine && (
          <p className="px-2 pb-1.5 text-[12px] font-medium text-[var(--gray)]">{usageLine}</p>
        )}
        <button type="button" onClick={onOpenSettings} className={`${row} hover:bg-[var(--focus)]`}>
          <GearIcon size={18} />
          Settings
        </button>
      </div>
    </aside>
  );
}
