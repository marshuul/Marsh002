import { SearchIcon } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BottomIcon,
  CheckCircle,
  CheckIcon,
  DeleteIcon,
  EditIcon,
  HiddenIcon,
  MoreVerticalIcon,
  NoStarIcon,
  StarIcon,
} from "../../../assets/icons";
import { MshDropdown } from "../../../components/ui/MshDropdown";
import { MshModal } from "../../../components/ui/MshModal";
import { useTouchScreen } from "../../../hooks/useTouchScreen";
import { chatBidiProps } from "../../../lib/bidi";
import type { DateGroupKey } from "../../../lib/dateGrouping";
import {
  formatChatAgo,
  groupConversations,
  matchesDateFilter,
  sidebarDateGroupLabel,
} from "../../../lib/dateGrouping";
import type { TFunction } from "../../../lib/i18n";
import { useTranslation } from "../../../lib/i18n";
import { fuzzySearch } from "../../../lib/utils";
import type { ConversationMeta } from "../../../types/agent";
import { useAgentData } from "./AgentDataContext";

type TimeFilter = "all" | DateGroupKey | "starred";

interface ChatRowProps {
  meta: ConversationMeta;
  isActive: boolean;
  selectionMode: boolean;
  isSelected: boolean;
  onOpen: (id: string) => void;
  onToggleSelect: (id: string) => void;
  onToggleStar: (id: string) => void;
  onMarkUnread: (id: string, unread: boolean) => void;
  onRename: (id: string, title: string) => void;
  onDeleteRequest: (id: string) => void;
  onEnterSelectionFor: (id: string) => void;
  t: TFunction;
}

function ChatRow({
  meta,
  isActive,
  selectionMode,
  isSelected,
  onOpen,
  onToggleSelect,
  onToggleStar,
  onMarkUnread,
  onRename,
  onDeleteRequest,
  onEnterSelectionFor,
  t,
}: ChatRowProps) {
  const isTouchScreen = useTouchScreen();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(meta.title);
  const titleBp = chatBidiProps(meta.title);
  const isTitleRtl = titleBp.dir === "rtl";
  const rowDirectionClass = isTitleRtl ? "[direction:rtl]" : "[direction:ltr]";

  const commitRename = () => {
    const trimmed = renameValue.trim();
    if (trimmed) onRename(meta.id, trimmed);
    setIsRenaming(false);
  };

  const handleRowClick = () => {
    if (selectionMode) onToggleSelect(meta.id);
    else onOpen(meta.id);
  };

  const highlighted = isRenaming || isMenuOpen || isActive || isSelected;

  return (
    <div
      dir={titleBp.dir}
      className={`group relative w-full rounded-[18px] transition-colors duration-150 ease ${rowDirectionClass} ${
        highlighted ? "bg-[var(--secondary-hover)]" : "hover:bg-[var(--focus)]"
      }`}
    >
      {isRenaming ? (
        <input
          autoFocus
          value={renameValue}
          onChange={(e) => setRenameValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitRename();
            } else if (e.key === "Escape") {
              e.preventDefault();
              setRenameValue(meta.title);
              setIsRenaming(false);
            }
          }}
          onBlur={commitRename}
          className="w-full bg-transparent text-[18px] font-[500] text-[var(--black)] rounded-[18px] px-[14px] py-[13px] outline-none"
        />
      ) : (
        <button
          type="button"
          dir={titleBp.dir}
          onClick={handleRowClick}
          className={`no-click-effect w-full flex flex-row items-center text-left px-[14px] py-[13px] rounded-[18px] outline-none ${rowDirectionClass}`}
        >
          <div
            className={`shrink-0 overflow-hidden flex items-center justify-center transition-all duration-200 ease ${
              selectionMode
                ? `w-[20px] opacity-100 ${isTitleRtl ? "ml-[14px]" : "mr-[14px]"}`
                : "w-0 opacity-0"
            }`}
          >
            <span
              className={`w-[20px] h-[20px] rounded-[8px] border-2 flex items-center justify-center shrink-0 transition-colors duration-150 ease ${
                isSelected
                  ? "bg-[var(--primary)] border-[var(--primary)]"
                  : "border-[var(--border)]"
              }`}
            >
              {isSelected && <CheckIcon width={15} height={15} color="var(--white)" />}
            </span>
          </div>

          <span
            dir={titleBp.dir}
            className={`flex flex-1 min-w-0 items-center [@media(max-width:500px)]:flex-col [@media(max-width:500px)]:items-stretch ${
              !selectionMode
                ? isTouchScreen
                  ? "me-[40px]"
                  : "[@media(max-width:500px)]:me-[40px]"
                : ""
            }`}
          >
            <span
              dir={titleBp.dir}
              className={`flex-1 min-w-0 truncate ${isTitleRtl ? "text-right" : "text-left"} text-[18px] font-[500] text-[var(--black)] ${titleBp.className} ${rowDirectionClass}`}
            >
              {meta.title || t("agent.newChat", "New Chat")}
            </span>

            <span className="shrink-0 relative w-[90px] h-[20px] ms-[12px] [@media(max-width:500px)]:w-auto [@media(max-width:500px)]:ms-0">
              <span
                className={`absolute inset-y-0 ${isTitleRtl ? "left-0" : "right-0"} flex items-center text-start text-[13px] text-[var(--gray)] whitespace-nowrap transition-opacity duration-200 ease [@media(max-width:500px)]:static ${
                  selectionMode || isTouchScreen
                    ? "opacity-100"
                    : isMenuOpen
                      ? "opacity-0 [@media(max-width:500px)]:opacity-100"
                      : "[@media(min-width:500.01px)]:group-hover:opacity-0"
                }`}
              >
                <bdi dir="auto" className="capitalize">
                  {formatChatAgo(meta.updatedAt, t)}
                </bdi>
              </span>
            </span>
          </span>
        </button>
      )}

      {!isRenaming && !selectionMode && (
        <div
          className={`absolute top-1/2 -translate-y-1/2 transition-all duration-200 ease ${
            isMenuOpen || isTouchScreen
              ? "end-[14px] opacity-100 pointer-events-auto"
              : "end-[6px] group-hover:end-[14px] opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
          }`}
        >
          <MshDropdown
            align="end"
            title={t("agent.actMoreOptions", "More Options")}
            onOpenChange={setIsMenuOpen}
            trigger={
              <button
                type="button"
                aria-label={t("agent.actMoreOptions", "More Options")}
                className={`w-[28px] h-[28px] flex items-center justify-center rounded-[10px] text-[var(--gray)] outline-none transition-colors duration-200 ease ${
                  isMenuOpen ? "bg-[var(--focus)]" : "hover:bg-[var(--focus)]"
                }`}
              >
                <MoreVerticalIcon width={16} height={16} />
              </button>
            }
            items={[
              {
                key: "select",
                label: t("agent.select", "Select"),
                icon: <CheckCircle width={18} height={18} />,
                onClick: () => onEnterSelectionFor(meta.id),
              },
              { key: "sep-select", separator: true },
              {
                key: "star",
                label: meta.starred
                  ? t("agent.unstar", "Remove from Starred")
                  : t("agent.star", "Star"),
                icon: meta.starred ? (
                  <NoStarIcon width={18} height={18} />
                ) : (
                  <StarIcon width={18} height={18} />
                ),
                onClick: () => onToggleStar(meta.id),
              },
              {
                key: "unread",
                label: meta.unread
                  ? t("agent.markRead", "Mark as read")
                  : t("agent.markUnread", "Mark as unread"),
                icon: <HiddenIcon width={18} height={18} />,
                onClick: () => onMarkUnread(meta.id, !meta.unread),
              },
              {
                key: "rename",
                label: t("agent.rename", "Rename"),
                icon: <EditIcon width={18} height={18} />,
                onClick: () => {
                  setRenameValue(meta.title);
                  setIsRenaming(true);
                },
              },
              { key: "sep-delete", separator: true },
              {
                key: "delete",
                label: t("agent.deleteChat", "Delete chat"),
                icon: <DeleteIcon width={18} height={18} />,
                variant: "destructive",
                onClick: () => onDeleteRequest(meta.id),
              },
            ]}
          />
        </div>
      )}
    </div>
  );
}

export default function AgentChats() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { index, activeId, selectConversation, remove, toggleStar, markUnread, rename } =
    useAgentData();
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<TimeFilter>("all");
  const [lastDateFilter, setLastDateFilter] = useState<Exclude<TimeFilter, "starred">>("all");

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectionBeforeSelectAll, setSelectionBeforeSelectAll] = useState<Set<string> | null>(
    null,
  );
  const [deleteModalId, setDeleteModalId] = useState<string | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const DATE_FILTERS: { key: Exclude<TimeFilter, "starred">; label: string }[] = [
    { key: "all", label: t("agent.archiveFilterAll") },
    { key: "today", label: t("agent.today") },
    { key: "yesterday", label: t("agent.yesterday") },
    { key: "thisWeek", label: t("agent.thisWeek") },
    { key: "thisMonth", label: t("agent.thisMonth") },
    { key: "thisYear", label: t("agent.thisYear") },
  ];
  const isDateFilterActive = activeFilter !== "starred";
  const activeDateLabel =
    DATE_FILTERS.find((f) => f.key === (isDateFilterActive ? activeFilter : lastDateFilter))
      ?.label ?? t("agent.archiveFilterAll");

  const groups = useMemo(() => {
    const q = query.trim();
    const filtered = index.filter((m) => {
      const matchesFilter =
        activeFilter === "all" ||
        (activeFilter === "starred" ? m.starred : matchesDateFilter(m.updatedAt, activeFilter));
      const matchesQuery = !q || fuzzySearch(q, m.title) || fuzzySearch(q, m.preview);
      return matchesFilter && matchesQuery;
    });
    return groupConversations(filtered);
  }, [index, query, activeFilter]);

  const visibleIds = useMemo(() => groups.flatMap((g) => g.items.map((m) => m.id)), [groups]);

  const handleSelect = (id: string) => {
    selectConversation(id);
    navigate("/");
  };

  const enterSelectionMode = useCallback(() => {
    setSelectionMode(true);
    setSelectedIds(new Set());
    setSelectionBeforeSelectAll(null);
  }, []);

  const enterSelectionModeFor = useCallback((id: string) => {
    setSelectionMode(true);
    setSelectedIds(new Set([id]));
    setSelectionBeforeSelectAll(null);
  }, []);

  const exitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedIds(new Set());
    setSelectionBeforeSelectAll(null);
  }, []);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const selectAllVisible = useCallback(() => {
    if (selectionBeforeSelectAll !== null) {
      const existingIds = new Set(index.map((conversation) => conversation.id));
      setSelectedIds(new Set([...selectionBeforeSelectAll].filter((id) => existingIds.has(id))));
      setSelectionBeforeSelectAll(null);
      return;
    }
    setSelectionBeforeSelectAll(new Set(selectedIds));
    setSelectedIds(new Set(visibleIds));
  }, [index, selectedIds, selectionBeforeSelectAll, visibleIds]);

  const handleBulkDelete = useCallback(async () => {
    const ids = Array.from(selectedIds);
    setBulkDeleteOpen(false);
    exitSelectionMode();
    await Promise.all(ids.map((id) => remove(id)));
  }, [selectedIds, remove, exitSelectionMode]);

  return (
    <div className="page flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Header */}
      <div className="shrink-0 px-[20px] py-[20px] mt-[70px]">
        <div className="flex items-center justify-between gap-[20px] max-w-[900px] mx-auto [@media(max-width:666px)]:flex-col [@media(max-width:666px)]:items-stretch [@media(max-width:666px)]:gap-[12px]">
          <h1 className="text-[32px] leading-none font-[600] text-[var(--black)] shrink-0">
            {t("agent.myChats")}
          </h1>
          <div className="flex items-center gap-[14px] bg-[var(--solid)] border border-[var(--border)] rounded-full px-[16px] h-[50px] w-full max-w-[320px] [@media(max-width:666px)]:max-w-none">
            <SearchIcon width={22} height={22} className="shrink-0" color="var(--gray)" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("agent.searchChats", "Search Chats")}
              className="flex-1 min-w-0 h-full bg-transparent text-[18px] text-[var(--black)] placeholder:text-[var(--gray)] focus:placeholder:opacity-0 outline-none focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Filters / selection toolbar */}
      <div className="shrink-0 px-[20px] pb-[12px]">
        <div className="max-w-[900px] mx-auto flex items-center justify-between gap-[12px]">
          {selectionMode ? (
            <>
              <span className="text-[15px] font-[600] text-[var(--black)] shrink-0">
                {t("agent.chatsSelectedCount", { count: selectedIds.size })}
              </span>
              <div className="flex items-center gap-[8px] shrink-0">
                <button
                  type="button"
                  onClick={selectAllVisible}
                  aria-pressed={selectionBeforeSelectAll !== null}
                  className="h-[32px] px-[10px] rounded-[12px] text-[15px] font-[500] bg-[var(--hover)] border border-[var(--focus)] text-[var(--black)] hover:bg-[var(--secondary-hover)] transition-colors outline-none"
                >
                  {t("agent.selectAll", "Select All")}
                </button>
                <button
                  type="button"
                  disabled={selectedIds.size === 0}
                  onClick={() => setBulkDeleteOpen(true)}
                  className="h-[32px] px-[10px] rounded-[12px] text-[15px] font-[600] bg-[var(--error-background)] text-[var(--error-text)] hover:bg-[var(--error-shade)] transition-colors outline-none disabled:opacity-40 disabled:pointer-events-none"
                >
                  {t("common.delete", "Delete")}
                </button>
                <div
                  aria-hidden="true"
                  className="h-[16px] shrink-0 border-s border-[var(--border)] mx-[4px]"
                />
                <button
                  type="button"
                  onClick={exitSelectionMode}
                  className="h-[32px] px-[10px] rounded-[12px] text-[15px] font-[500] bg-[var(--hover)] border border-[var(--focus)] text-[var(--black)] hover:bg-[var(--focus)] transition-colors outline-none"
                >
                  {t("common.cancel", "Cancel")}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-[8px] min-w-0">
                <MshDropdown
                  align="start"
                  title={t("agent.filterChats", "Filter Chats")}
                  trigger={(isOpen) => (
                    <button
                      type="button"
                      onClick={() => {
                        if (!isDateFilterActive) setActiveFilter(lastDateFilter);
                      }}
                      className={`shrink-0 h-[30px] pl-[8px] pr-[6px] rounded-[12px] text-[15px] font-[500] border flex items-center gap-[2px] transition-all duration-150 outline-none whitespace-nowrap ${
                        isDateFilterActive
                          ? "bg-[var(--color)] border-[var(--color)] text-[var(--white)]"
                          : "bg-[var(--hover)] border-[var(--focus)] text-[var(--black)] hover:bg-[var(--secondary-hover)]"
                      }`}
                    >
                      <span>{activeDateLabel}</span>
                      <BottomIcon
                        width={20}
                        height={20}
                        className={`transition-transform duration-200 ease ${isOpen ? "rotate-180" : ""}`}
                      />
                    </button>
                  )}
                  items={DATE_FILTERS.map((f) => ({
                    key: f.key,
                    label: f.label,
                    active: activeFilter === f.key,
                    onClick: () => {
                      setActiveFilter(f.key);
                      setLastDateFilter(f.key);
                    },
                  }))}
                />
                <button
                  type="button"
                  onClick={() => setActiveFilter("starred")}
                  className={`shrink-0 h-[30px] px-[8px] rounded-[12px] text-[15px] font-[500] border transition-all duration-150 outline-none whitespace-nowrap ${
                    activeFilter === "starred"
                      ? "bg-[var(--color)] border-[var(--color)] text-[var(--white)]"
                      : "bg-[var(--hover)] border-[var(--focus)] text-[var(--black)] hover:bg-[var(--secondary-hover)]"
                  }`}
                >
                  {t("agent.starred")}
                </button>
              </div>
              <button
                type="button"
                onClick={enterSelectionMode}
                className="shrink-0 h-[32px] px-[10px] rounded-[12px] text-[15px] font-[500] bg-[var(--hover)] border border-[var(--focus)] text-[var(--black)] hover:bg-[var(--secondary-hover)] transition-colors outline-none"
              >
                {t("agent.selectChats", "Select Chats")}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto px-[20px] py-[10px]">
        <div className="max-w-[900px] mx-auto">
          {groups.length === 0 ? (
            <div className="flex flex-col items-center gap-[16px] py-[40px]">
              <p className="text-[16px] font-[500] text-[var(--black)] text-center capitalize">
                {query.trim()
                  ? t("agent.noResults", "No chats found")
                  : t("agent.noChats", "No chats yet")}
              </p>
            </div>
          ) : (
            groups.map((group) => (
              <div key={group.key} className="mb-[16px]">
                <div className="flex items-center gap-[12px] px-[4px] pb-[4px] pt-[8px]">
                  <p className="shrink-0 text-[16px] text-[var(--gray)] font-[500]">
                    {sidebarDateGroupLabel(t, group)}
                  </p>
                  <div aria-hidden="true" className="flex-1 border-b border-[var(--focus)]" />
                </div>
                <div className="flex flex-col gap-[4px]">
                  {group.items.map((meta) => (
                    <ChatRow
                      key={meta.id}
                      meta={meta}
                      isActive={activeId === meta.id}
                      selectionMode={selectionMode}
                      isSelected={selectedIds.has(meta.id)}
                      onOpen={handleSelect}
                      onToggleSelect={toggleSelect}
                      onToggleStar={toggleStar}
                      onMarkUnread={markUnread}
                      onRename={rename}
                      onDeleteRequest={setDeleteModalId}
                      onEnterSelectionFor={enterSelectionModeFor}
                      t={t}
                    />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Single delete confirmation */}
      <MshModal
        isOpen={!!deleteModalId}
        onClose={() => setDeleteModalId(null)}
        title={t("agent.deleteChatConfirmTitle", "Delete Chat")}
        footer={
          <div className="flex items-center justify-end gap-[6px] px-[20px] pb-[20px]">
            <button
              onClick={() => setDeleteModalId(null)}
              className="w-auto h-[32px] px-[8px] rounded-[10px] bg-[var(--hover)] border border-[var(--focus)] text-[14px] font-[500] text-[var(--black)] hover:bg-[var(--focus)] transition-colors outline-none"
            >
              {t("common.cancel", "Cancel")}
            </button>
            <button
              onClick={() => {
                if (deleteModalId) {
                  void remove(deleteModalId);
                  setDeleteModalId(null);
                }
              }}
              className="w-auto h-[32px] px-[8px] rounded-[10px] bg-[var(--error-background)] text-[var(--error-text)] text-[14px] font-[600] hover:bg-[var(--error-shade)] transition-colors outline-none shadow-sm"
            >
              {t("common.delete", "Delete")}
            </button>
          </div>
        }
      >
        <p className="text-[14px] text-[var(--gray)] font-[500]">
          {t(
            "agent.deleteChatConfirmDesc",
            "Are you sure you want to delete this chat? This action cannot be undone.",
          )}
        </p>
      </MshModal>

      {/* Bulk delete confirmation */}
      <MshModal
        isOpen={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        title={t("agent.deleteSelectedTitle", "Delete Chats")}
        footer={
          <div className="flex items-center justify-end gap-[6px] px-[20px] pb-[20px]">
            <button
              onClick={() => setBulkDeleteOpen(false)}
              className="w-auto h-[32px] px-[8px] rounded-[10px] bg-[var(--hover)] border border-[var(--focus)] text-[14px] font-[500] text-[var(--black)] hover:bg-[var(--focus)] transition-colors outline-none"
            >
              {t("common.cancel", "Cancel")}
            </button>
            <button
              onClick={() => void handleBulkDelete()}
              className="w-auto h-[32px] px-[8px] rounded-[10px] bg-[var(--error-background)] text-[var(--error-text)] text-[14px] font-[600] hover:bg-[var(--error-shade)] transition-colors outline-none shadow-sm"
            >
              {t("common.delete", "Delete")}
            </button>
          </div>
        }
      >
        <p className="text-[14px] text-[var(--gray)] font-[500]">
          {t("agent.deleteSelectedDesc", { count: selectedIds.size })}
        </p>
      </MshModal>
    </div>
  );
}
