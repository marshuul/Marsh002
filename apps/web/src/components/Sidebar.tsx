import type { Conversation } from "@marsh002/core";
import { NavLink } from "react-router";
import { PlusIcon, SearchIcon, SettingsIcon, TrashIcon } from "./Icons";
import { VoidOrb } from "./VoidOrb";

interface Props {
  assistantName: string;
  conversations: Conversation[];
  search: string;
  onSearch: (value: string) => void;
  usageLine?: string | undefined;
  onNew: () => void;
  onDelete: (id: string) => void;
  onOpenSettings: () => void;
}

const row =
  "flex h-[36px] w-full items-center gap-2 rounded-[10px] px-2 text-[14px] font-medium text-[var(--primary)] transition-colors";

export function Sidebar({
  assistantName,
  conversations,
  search,
  onSearch,
  usageLine,
  onNew,
  onDelete,
  onOpenSettings,
}: Props) {
  return (
    <aside className="flex h-full w-[268px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--solid)]">
      <div className="flex items-center gap-2.5 px-4 pt-4 pb-3">
        <VoidOrb size={28} />
        <span className="truncate text-[17px] font-bold text-[var(--primary)]">
          {assistantName}
        </span>
      </div>

      <div className="flex flex-col gap-1 px-2">
        <button type="button" onClick={onNew} className={`${row} hover:bg-[var(--focus)]`}>
          <PlusIcon size={18} />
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
          <div key={c.id} className="group relative">
            <NavLink
              to={`/c/${c.id}`}
              className={({ isActive }) =>
                `${row} pr-9 ${isActive ? "bg-[var(--secondary-hover)]" : "hover:bg-[var(--focus)]"}`
              }
            >
              <span className="block truncate">{c.title}</span>
            </NavLink>
            <button
              type="button"
              aria-label={`Delete ${c.title}`}
              onClick={() => onDelete(c.id)}
              className="absolute top-1/2 right-1 flex size-[26px] -translate-y-1/2 items-center justify-center rounded-full text-[var(--gray)] opacity-0 transition-all group-hover:opacity-100 hover:bg-[var(--focus)] hover:text-[var(--black)] focus:opacity-100 [@media(hover:none)]:opacity-100"
            >
              <TrashIcon size={14} />
            </button>
          </div>
        ))}
      </nav>

      <div className="border-t border-[var(--border)] p-2">
        {usageLine && (
          <p className="px-2 pb-1.5 text-[12px] font-medium text-[var(--gray)]">{usageLine}</p>
        )}
        <button type="button" onClick={onOpenSettings} className={`${row} hover:bg-[var(--focus)]`}>
          <SettingsIcon size={18} />
          Settings
        </button>
      </div>
    </aside>
  );
}
