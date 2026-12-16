import type { Conversation } from "@marsh002/core";
import { NavLink } from "react-router";

interface Props {
  conversations: Conversation[];
  onNew: () => void;
  onDelete: (id: string) => void;
  onOpenSettings: () => void;
}

export function Sidebar({ conversations, onNew, onDelete, onOpenSettings }: Props) {
  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/50">
      <div className="p-3">
        <button
          type="button"
          onClick={onNew}
          className="w-full rounded-lg bg-[var(--accent)] px-3 py-2 font-medium text-white"
        >
          New chat
        </button>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-2">
        {conversations.map((c) => (
          <div key={c.id} className="group flex items-center">
            <NavLink
              to={`/c/${c.id}`}
              className={({ isActive }) =>
                `flex-1 truncate rounded-lg px-3 py-2 text-sm ${isActive ? "bg-zinc-200 dark:bg-zinc-800" : "hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60"}`
              }
            >
              {c.title}
            </NavLink>
            <button
              type="button"
              aria-label={`Delete ${c.title}`}
              onClick={() => onDelete(c.id)}
              className="ml-1 hidden rounded px-2 text-zinc-500 hover:text-red-500 group-hover:block"
            >
              ×
            </button>
          </div>
        ))}
      </nav>
      <div className="border-t border-zinc-200 p-3 dark:border-zinc-800">
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60"
        >
          Settings
        </button>
      </div>
    </aside>
  );
}
