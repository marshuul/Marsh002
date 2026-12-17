import { normalizeConversationTitle } from "@marsh002/core";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AiMenuIcon,
  ArchiveIcon,
  BottomIcon,
  ChatsIcon,
  CloseIcon,
  CreateIcon,
  DeleteIcon,
  EditIcon,
  GearIcon,
  HiddenIcon,
  MoreVerticalIcon,
  NoStarIcon,
  SearchIcon,
  StarIcon,
  TemporaryIcon,
} from "../../../../assets/icons";
import { AgentLogo } from "../../../../components/logo/AgentLogo";
import Spinner from "../../../../components/spinner/Spinner";
import { MshDropdown } from "../../../../components/ui/MshDropdown";
import { MshModal } from "../../../../components/ui/MshModal";
import MshTooltip from "../../../../components/ui/MshTooltip";
import { useAuth } from "../../../../contexts/AuthContext";
import { useAccountStorage } from "../../../../hooks/useAccountStorage";
import { useMarqueeAnimation } from "../../../../hooks/useMarqueeAnimation";
import { chatBidiProps } from "../../../../lib/bidi";
import { groupConversations, sidebarDateGroupLabel } from "../../../../lib/dateGrouping";
import { useTranslation } from "../../../../lib/i18n";
import type { Conversation, ConversationMeta } from "../../../../types/agent";

function ConversationTitle({ title, className }: { title: string; className: string }) {
  const { dir, className: fontClassName } = chatBidiProps(title);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLSpanElement>(null);
  const [isHovered, setIsHovered] = useState(false);
  const overflowing = useMarqueeAnimation({
    viewportRef,
    trackRef,
    copyRef,
    text: title,
    dir,
    className: `${fontClassName} ${className}`,
    gap: 24,
    fadeEnabled: false,
    pause: 500,
    speed: 32,
    shouldAnimate: isHovered,
  });
  const mask = overflowing
    ? `linear-gradient(to ${dir === "rtl" ? "left" : "right"}, black max(calc(100% - 18px), 75%), transparent)`
    : undefined;
  const textClassName = `block w-max shrink-0 whitespace-nowrap ${fontClassName} ${className}`;

  return (
    <div
      ref={viewportRef}
      dir={dir}
      title={title}
      className="relative flex w-fit min-w-0 max-w-full overflow-hidden select-none rtl:text-right"
      onPointerEnter={() => setIsHovered(true)}
      onPointerLeave={() => setIsHovered(false)}
      style={{ maskImage: mask, WebkitMaskImage: mask }}
    >
      <span className="sr-only">{title}</span>
      <div
        ref={trackRef}
        aria-hidden="true"
        className="relative flex w-max shrink-0 whitespace-nowrap"
      >
        <span ref={copyRef} className={textClassName}>
          {title}
        </span>
        <span
          className={overflowing ? `absolute top-0 ${textClassName}` : "hidden"}
          style={{ insetInlineStart: "calc(100% + 24px)" }}
        >
          {title}
        </span>
      </div>
    </div>
  );
}

function TitleLabel({ meta, isGenerating }: { meta: ConversationMeta; isGenerating: boolean }) {
  const { t } = useTranslation();
  const revealedRef = useRef<Set<string>>(new Set());
  const title = normalizeConversationTitle(meta.title) || t("agent.newChat", "New Chat");

  if (isGenerating) {
    return (
      <span className="shimmer-text text-[15px] font-[500] truncate" dir="ltr">
        {t("agent.generatingTitle", "Generating...")}
      </span>
    );
  }

  const isNewlyRevealed = !!meta.title && !revealedRef.current.has(meta.id);
  if (isNewlyRevealed) revealedRef.current.add(meta.id);

  return (
    <ConversationTitle
      title={title}
      className={`text-[15px] text-[var(--black)] font-[500] ${isNewlyRevealed ? "title-type" : ""}`}
    />
  );
}

interface ChatSidebarProps {
  index: ConversationMeta[];
  isChatIndexLoading: boolean;
  activeId: string | null;
  collapsed: boolean;
  width: number;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
  generatingTitleForId: string | null;
  isEmptyState: boolean;
  onToggle: () => void;
  onResize: (width: number) => void;
  onNewChat: () => void;
  onSearchChats: () => void;
  onArchives: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onToggleStar: (id: string) => void;
  onMarkUnread: (id: string, unread: boolean) => void;
  onRename: (id: string, title: string) => void;
  isTemporary: boolean;
  temporaryConversation: Conversation | null;
  onResumeTemporary: () => void;
  onEndTemporary: () => void;
}

function ChatSidebar({
  index,
  isChatIndexLoading,
  activeId,
  collapsed: collapsedProp,
  width,
  mobileOpen = false,
  onMobileClose,
  generatingTitleForId,
  isEmptyState,
  onToggle,
  onResize,
  onNewChat,
  onSearchChats,
  onArchives,
  onSelect,
  onDelete,
  onToggleStar,
  onMarkUnread,
  onRename,
  isTemporary,
  temporaryConversation,
  onResumeTemporary,
  onEndTemporary,
}: ChatSidebarProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { assistantName, settings } = useAuth();
  const isFloating = settings.appearance.floatingSidebar;
  const accountLocalStorage = useAccountStorage();
  const groups = useMemo(() => groupConversations(index), [index]);
  const isSearch = pathname === "/chats";
  const isArchives = pathname === "/archives";
  const isSettings = pathname.startsWith("/settings");

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === "g") {
        e.preventDefault();
        onSearchChats();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onSearchChats]);

  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 830px)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 830px)");
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const [mobileSidebarReady, setMobileSidebarReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setMobileSidebarReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const collapsed = isMobile ? false : collapsedProp;
  const [showCollapsedSearch, setShowCollapsedSearch] = useState(false);

  useEffect(() => {
    if (!collapsed) {
      setShowCollapsedSearch(false);
      return;
    }

    const timeout = window.setTimeout(() => {
      setShowCollapsedSearch(true);
    }, 210);

    return () => window.clearTimeout(timeout);
  }, [collapsed]);

  const MIN_SIDEBAR_WIDTH = 240;
  const MAX_SIDEBAR_WIDTH = 600;
  const COLLAPSE_THRESHOLD = 32;
  const sidebarWidth = Math.min(
    MAX_SIDEBAR_WIDTH,
    Math.max(MIN_SIDEBAR_WIDTH, Number.isFinite(width) ? width : MIN_SIDEBAR_WIDTH),
  );
  const [isResizing, setIsResizing] = useState(false);
  const [isResizeExpanding, setIsResizeExpanding] = useState(false);
  const resizeStartRef = useRef<{ x: number; width: number } | null>(null);
  const dragCollapsedRef = useRef(false);
  const resizeExpansionTransitionRef = useRef(false);

  const getResizeWidth = useCallback((clientX: number, start: { x: number; width: number }) => {
    const isRtl = document.documentElement.dir === "rtl";
    const delta = isRtl ? start.x - clientX : clientX - start.x;
    return start.width + delta;
  }, []);

  const handleResizeStart = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (isMobile) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);

      // A collapsed sidebar is physically 54px wide. Starting from its saved
      // expanded width makes the edge jump away from the pointer on reopen.
      // Keep the pointer baseline tied to the width currently on screen.
      dragCollapsedRef.current = collapsed;
      resizeStartRef.current = {
        x: event.clientX,
        width: collapsed ? 54 : sidebarWidth,
      };
      // Direct tracking is used until a collapsed sidebar is reopened.
      setIsResizing(true);
    },
    [collapsed, isMobile, sidebarWidth],
  );

  const handleResizeMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const start = resizeStartRef.current;
      if (!start) return;
      const nextWidth = getResizeWidth(event.clientX, start);

      if (!dragCollapsedRef.current && nextWidth < MIN_SIDEBAR_WIDTH - COLLAPSE_THRESHOLD) {
        dragCollapsedRef.current = true;
        resizeExpansionTransitionRef.current = false;
        setIsResizeExpanding(false);
        // Let the intentional collapse retain the sidebar's normal animation.
        setIsResizing(false);
        onToggle();
        return;
      }

      if (dragCollapsedRef.current) {
        if (nextWidth < MIN_SIDEBAR_WIDTH) return;
        dragCollapsedRef.current = false;
        // Reopen toward the width under the active pointer. The normal width
        // transition makes this return feel smooth, then direct tracking
        // resumes once that transition reaches the live cursor width.
        resizeExpansionTransitionRef.current = true;
        setIsResizeExpanding(true);
        setIsResizing(false);
        onToggle();
      }

      onResize(Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, nextWidth)));
    },
    [getResizeWidth, onResize, onToggle],
  );

  const handleResizeEnd = useCallback(() => {
    resizeStartRef.current = null;
    dragCollapsedRef.current = false;
    resizeExpansionTransitionRef.current = false;
    setIsResizeExpanding(false);
    setIsResizing(false);
  }, []);

  const handleSidebarTransitionEnd = useCallback((event: React.TransitionEvent<HTMLElement>) => {
    if (
      event.target !== event.currentTarget ||
      event.propertyName !== "width" ||
      !resizeExpansionTransitionRef.current ||
      !resizeStartRef.current
    ) {
      return;
    }
    resizeExpansionTransitionRef.current = false;
    setIsResizeExpanding(false);
    setIsResizing(true);
  }, []);

  const [sidebarHovered, setSidebarHovered] = useState(false);

  const [isScrolled, setIsScrolled] = useState(false);
  const handleSidebarScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    setIsScrolled(e.currentTarget.scrollTop > 0);
  }, []);
  useEffect(() => {
    if (collapsed) setIsScrolled(false);
  }, [collapsed]);

  // Scroll the active chat's button into view once on load (e.g. after the
  // last-used conversation is auto-restored), without disrupting the user
  // if they later switch chats themselves.
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const hasAutoScrolledRef = useRef(false);
  useEffect(() => {
    if (hasAutoScrolledRef.current || !activeId || collapsed) return;
    const el = itemRefs.current[activeId];
    if (!el) return;
    hasAutoScrolledRef.current = true;
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeId, collapsed, groups]);

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const commitRename = useCallback(() => {
    setRenamingId((id) => {
      if (id) {
        const trimmed = renameValue.trim();
        if (trimmed) onRename(id, trimmed);
      }
      return null;
    });
  }, [renameValue, onRename]);

  const [deleteModalId, setDeleteModalId] = useState<string | null>(null);

  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(() => {
    try {
      const stored = accountLocalStorage.getItem("agent-sidebar-collapsed-groups");
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });

  const toggleGroup = useCallback((key: string) => {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      accountLocalStorage.setItem("agent-sidebar-collapsed-groups", JSON.stringify(next));
      return next;
    });
  }, []);

  const hideText = collapsed ? "max-w-0 opacity-0 overflow-hidden" : "max-w-[200px] opacity-100";
  const textCls = `whitespace-nowrap transition-all duration-200 ease ${hideText}`;

  const myChatsButton = (
    <MshTooltip
      label={t("agent.myChats", "My Chats")}
      side="end"
      offset={6}
      disabled={!showCollapsedSearch}
      className="w-full"
    >
      <button
        type="button"
        onClick={onSearchChats}
        aria-label={t("agent.myChats", "My Chats")}
        className={`w-full h-[36px] flex items-center rounded-[14px] transition-[background-color,padding,gap] duration-200 ease outline-none ${collapsed ? "gap-0 ps-[8.5px] pe-0" : "gap-[10px] px-[10px]"} ${isSearch ? "bg-[var(--secondary-hover)]" : "hover:bg-[var(--focus)]"}`}
      >
        <ChatsIcon
          width={19}
          height={19}
          color="var(--primary)"
          className="shrink-0 transition-colors duration-200 ease"
        />
        <span className={`text-[15px] font-[500] text-[var(--black)] truncate ${textCls}`}>
          {t("agent.myChats", "My Chats")}
        </span>
      </button>
    </MshTooltip>
  );

  const archivesButton = (
    <MshTooltip
      label={t("agent.archives", "Archives")}
      side="end"
      offset={6}
      disabled={!collapsed}
      className="w-full"
    >
      <button
        type="button"
        onClick={onArchives}
        aria-label={t("agent.archives", "Archives")}
        className={`w-full h-[36px] flex items-center rounded-[14px] transition-[background-color,padding,gap] duration-200 ease outline-none ${collapsed ? "gap-0 ps-[8.5px] pe-0" : "gap-[10px] px-[10px]"} ${isArchives ? "bg-[var(--secondary-hover)]" : "hover:bg-[var(--focus)]"}`}
      >
        <ArchiveIcon
          className="shrink-0 transition-colors duration-200 ease"
          color="var(--primary)"
          width={19}
          height={19}
        />
        <span className={`text-[15px] font-[500] text-[var(--black)] truncate ${textCls}`}>
          {t("agent.archives", "Archives")}
        </span>
      </button>
    </MshTooltip>
  );

  const collapsedSearchButton = (
    <MshTooltip
      label={t("agent.searchChats", "Search Chats")}
      side="end"
      offset={6}
      disabled={!collapsed}
      className="w-full"
    >
      <button
        type="button"
        onClick={onSearchChats}
        aria-label={t("agent.searchChats", "Search Chats")}
        className="w-full h-[36px] flex items-center justify-center gap-0 px-0 rounded-[14px] transition-colors outline-none hover:bg-[var(--focus)]"
      >
        <SearchIcon
          width={20}
          height={20}
          color="var(--primary)"
          className="shrink-0 transition-colors duration-200 ease"
        />
        <span className={`text-[13px] font-[500] text-[var(--black)] truncate ${textCls}`}>
          {t("agent.searchChats", "Search Chats")}
        </span>
      </button>
    </MshTooltip>
  );

  return (
    <>
      <div
        onClick={onMobileClose}
        className={`hidden @max-[830px]:block absolute inset-0 bg-[color-mix(in_srgb,var(--overlay-solid)_50%,transparent)] z-[39] transition-opacity duration-200 ease ${
          mobileOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
      />
      <aside
        onTransitionEnd={handleSidebarTransitionEnd}
        onMouseEnter={() => setSidebarHovered(true)}
        onMouseLeave={() => setSidebarHovered(false)}
        onClick={(e) => {
          if (isMobile || !collapsed) return;
          const target = e.target as HTMLElement;
          if (target.closest("button, a, input, [data-no-collapse]")) return;
          onToggle();
        }}
        style={{ width: collapsed ? 54 : sidebarWidth }}
        className={`page relative shrink-0 h-full bg-[var(--solid)] flex flex-col shadow-md transition-[width] duration-200 ease z-30 ${
          isResizing ? "!transition-none select-none" : ""
        } ${isResizeExpanding ? "!duration-100" : ""} ${
          isFloating
            ? "@[831px]:h-auto @[831px]:my-[6px] @[831px]:ms-[6px] @[831px]:me-[6px] @[831px]:rounded-[20px] @[831px]:border @[831px]:border-[var(--border)]"
            : "@[831px]:border-e @[831px]:border-[var(--border)]"
        } @max-[830px]:absolute @max-[830px]:inset-y-0 @max-[830px]:start-0 @max-[830px]:z-40 @max-[830px]:w-[260px] @max-[830px]:!max-w-[80vw] @max-[830px]:border-e @max-[830px]:border-[var(--border)] @max-[830px]:transition-transform @max-[830px]:duration-300 @max-[830px]:ease ${
          mobileOpen
            ? "@max-[830px]:translate-x-0"
            : "@max-[830px]:-translate-x-full @max-[830px]:rtl:translate-x-full"
        } ${
          !mobileSidebarReady && !mobileOpen
            ? "max-[830px]:invisible max-[830px]:!transition-none"
            : ""
        } ${collapsed ? "@[831px]:cursor-pointer" : ""}`}
      >
        <div
          data-no-collapse
          role="separator"
          aria-orientation="vertical"
          aria-label={t("agent.resizeSidebar", "Resize sidebar")}
          onPointerDown={handleResizeStart}
          onPointerMove={handleResizeMove}
          onPointerUp={handleResizeEnd}
          onPointerCancel={handleResizeEnd}
          onLostPointerCapture={handleResizeEnd}
          className="hidden @[831px]:block absolute inset-y-0 -end-[6px] z-50 w-[12px] cursor-col-resize touch-none outline-none"
        />
        <div className="h-[50px] shrink-0 flex items-center justify-between px-[10px] py-[28px]">
          <div
            className={`flex items-center gap-[8px] overflow-hidden transition-all duration-200 ease ${
              collapsed ? "max-w-0 opacity-0" : "max-w-[160px] opacity-100 ps-[1px]"
            }`}
          >
            <AgentLogo className="w-[32px] h-[32px] shrink-0 object-contain" />
            <div className="h-full items-start justify-start flex flex-col gap-y-[4px] mt-[7px]">
              <span
                className="text-[16px] uppercase leading-none text-[var(--primary)] whitespace-nowrap"
                style={{ fontFamily: "var(--jet-font)" }}
              >
                {assistantName}
              </span>
              <span
                className="text-[12px] uppercase leading-none text-[var(--text)] whitespace-nowrap"
                style={{ fontFamily: "var(--jet-font)" }}
              >
                Marsh002
              </span>
            </div>
          </div>

          <div className="shrink-0 @max-[830px]:hidden flex items-center gap-[2px]">
            {!collapsed && (
              <MshTooltip label={t("agent.searchChats", "Search Chats")}>
                <button
                  type="button"
                  onClick={onSearchChats}
                  aria-label={t("agent.searchChats", "Search Chats")}
                  className="w-[36px] h-[36px] flex items-center justify-center rounded-[13px] hover:bg-[var(--focus)] transition-colors"
                >
                  <SearchIcon width={20} height={20} color="var(--primary)" />
                </button>
              </MshTooltip>
            )}

            <MshTooltip
              label={collapsed ? t("agent.expand") : t("agent.collapse")}
              side={collapsed ? "end" : "bottom"}
              offset={collapsed ? 6 : 0}
            >
              <button
                type="button"
                onClick={onToggle}
                aria-label={collapsed ? t("agent.expand") : t("agent.collapse")}
                className={`relative w-[36px] h-[36px] flex items-center justify-center rounded-[14px] hover:bg-[var(--focus)] transition-colors ${collapsed ? "ml-[-2px]" : undefined}`}
              >
                <AgentLogo
                  className={`absolute inset-0 m-auto w-[32px] h-[32px] object-contain transition-opacity duration-200 ease ${
                    collapsed && !sidebarHovered ? "opacity-100" : "opacity-0"
                  }`}
                />
                <AiMenuIcon
                  color="var(--primary)"
                  width={20}
                  height={20}
                  className={`absolute inset-0 m-auto transition-opacity duration-200 ease ${
                    collapsed && !sidebarHovered ? "opacity-0" : "opacity-100"
                  }`}
                />
              </button>
            </MshTooltip>
          </div>

          <button
            type="button"
            onClick={onMobileClose}
            aria-label={t("agent.close", "Close")}
            className="hidden @max-[830px]:flex w-[36px] h-[36px] items-center justify-center rounded-[12px] hover:bg-[var(--focus)] transition-colors shrink-0"
          >
            <CloseIcon className="w-[25px] h-[25px]" color="var(--primary)" />
          </button>
        </div>

        <div
          className={`flex flex-col gap-[2px] px-[8px] border-b border-dashed transition-all duration-200 ease ${collapsed ? "mt-[40px]" : undefined} ${isScrolled ? "pb-[6px] border-[var(--border)]" : "pb-[2px] border-transparent"}`}
        >
          <MshTooltip
            label={t("agent.newChat", "New Chat")}
            side="end"
            offset={6}
            disabled={!collapsed}
            className="w-full"
          >
            <button
              type="button"
              onClick={onNewChat}
              aria-label={t("agent.newChat", "New Chat")}
              className={`w-full h-[36px] flex items-center rounded-[14px] transition-[background-color,padding,gap] duration-200 ease outline-none ${collapsed ? "gap-0 ps-[8px] pe-0" : "gap-[10px] px-[10px]"} ${
                isEmptyState ? "bg-[var(--secondary-hover)]" : "hover:bg-[var(--focus)]"
              }`}
            >
              <CreateIcon
                className="shrink-0 transition-colors duration-200 ease"
                color="var(--primary)"
                width={20}
                height={20}
              />
              <span className={`text-[15px] font-[500] text-[var(--black)] truncate ${textCls}`}>
                {t("agent.newChat", "New Chat")}
              </span>
            </button>
          </MshTooltip>

          {collapsed && (
            <>
              {myChatsButton}
              {archivesButton}
            </>
          )}
          <div
            className={`overflow-hidden transition-[max-height,opacity] duration-200 ease ${
              showCollapsedSearch
                ? "max-h-[36px] opacity-100"
                : "max-h-0 -mb-[2px] opacity-0 pointer-events-none"
            }`}
          >
            {collapsedSearchButton}
          </div>
        </div>

        {!collapsed && (
          <div
            className="flex-1 overflow-y-auto px-[8px] pb-[6px]"
            style={{ scrollbarWidth: "thin" }}
            onScroll={handleSidebarScroll}
          >
            <div className="flex flex-col gap-[2px] pb-[6px]">
              {myChatsButton}
              {archivesButton}
            </div>
            {temporaryConversation && (
              <div className="mb-[10px]">
                <div className="w-[80%] border-b border-[var(--border)] mx-auto mb-[7px]"></div>
                <div
                  className={`group relative w-full h-[36px] items-center justify-between flex rounded-[10px] transition-[background] duration-200 ease ${
                    isTemporary ? "bg-[var(--secondary-hover)]" : "hover:bg-[var(--focus)]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={onResumeTemporary}
                    className="flex-1 min-w-0 flex items-center gap-[8px] px-[8px] py-[8px] text-start"
                  >
                    <TemporaryIcon
                      className="shrink-0"
                      color="var(--primary)"
                      width={18}
                      height={18}
                    />
                    <span className="block truncate text-[14px] text-[var(--primary)] font-[500]">
                      {t("agent.temporaryChat", "Temporary Chat")}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onEndTemporary}
                    aria-label={t("agent.endTemporaryChat", "End temporary chat")}
                    className="shrink-0 w-[26px] h-[26px] me-[4px] flex items-center justify-center rounded-full opacity-0 group-hover:opacity-100 hover:bg-[var(--focus)] transition-all"
                  >
                    <DeleteIcon color="var(--error-text)" width={14} height={14} />
                  </button>
                </div>
              </div>
            )}
            {isChatIndexLoading ? (
              <div className="flex min-h-[136px] items-center justify-center" aria-busy="true">
                <Spinner />
              </div>
            ) : groups.length === 0 ? (
              <div
                className={`flex flex-col items-center mt-[40px] px-[20px] transition-opacity duration-200 ease ${collapsed ? "opacity-0" : "opacity-100"}`}
              >
                <p className="text-[16px] font-[500] text-[var(--black)] text-center max-w-full truncate">
                  {t("agent.noChats", "No chats yet")}
                </p>
              </div>
            ) : (
              groups.map((group) => (
                <div key={group.key} className="mb-[10px]">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.key)}
                    className="group/grp w-full flex items-center justify-between px-[8px] pb-[2px] pt-[10px]"
                  >
                    <p className="text-[12px] text-[var(--gray)] font-[500] group-hover/grp:text-[var(--primary)] transition-colors">
                      {sidebarDateGroupLabel(t, group)}
                    </p>
                    <BottomIcon
                      width={16}
                      height={16}
                      className={`text-[var(--gray)] group-hover/grp:text-[var(--primary)] transition-all duration-200 ${collapsedGroups[group.key] ? "ltr:-rotate-90 rtl:rotate-90" : ""}`}
                    />
                  </button>
                  {!collapsedGroups[group.key] && (
                    <div className="flex flex-col gap-y-[4px]">
                      {group.items.map((meta) => {
                        const rowDir = chatBidiProps(meta.title).dir;
                        const isRtlTitle = rowDir === "rtl";
                        const isRenaming = renamingId === meta.id;
                        const isActive = activeId === meta.id;
                        const isMenuOpen = openMenuId === meta.id;

                        return (
                          <div
                            key={meta.id}
                            ref={(el) => {
                              itemRefs.current[meta.id] = el;
                            }}
                            dir={rowDir}
                            className={`group relative w-full h-[36px] overflow-hidden border rounded-[14px] transition-[background,border] duration-200 ease ${
                              isRenaming || isActive || isMenuOpen
                                ? "bg-[var(--shiny)] border-[var(--border)]"
                                : "border-transparent hover:bg-[var(--shiny)]"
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
                                    setRenamingId(null);
                                  }
                                }}
                                onBlur={commitRename}
                                className="absolute inset-0 w-full bg-transparent text-[14px] font-[500] text-[var(--black)] rounded-[14px] px-[10px] py-[8px]"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => onSelect(meta.id)}
                                className="absolute inset-0 w-full flex items-center text-start px-[10px] py-[8px]"
                              >
                                <div className="block min-w-0 w-full">
                                  <TitleLabel
                                    meta={meta}
                                    isGenerating={generatingTitleForId === meta.id}
                                  />
                                </div>
                              </button>
                            )}

                            {!isRenaming && (
                              <div
                                className={`absolute inset-y-0 w-[64px] pointer-events-none ${
                                  isRtlTitle ? "left-0" : "right-0"
                                }`}
                              >
                                <div
                                  aria-hidden="true"
                                  className={`absolute inset-y-0 from-[var(--shiny)] via-[var(--shiny)] to-transparent transition-[opacity,width] duration-200 ease ${
                                    isRtlTitle
                                      ? "left-0 rounded-tl-[14px] rounded-bl-[14px] bg-gradient-to-r"
                                      : "right-0 rounded-tr-[14px] rounded-br-[14px] bg-gradient-to-l"
                                  } ${
                                    meta.unread
                                      ? isMenuOpen
                                        ? "w-[64px] opacity-100"
                                        : "w-[40px] opacity-100 group-hover:w-[64px]"
                                      : isMenuOpen
                                        ? "w-[40px] opacity-100"
                                        : "w-[40px] opacity-0 group-hover:opacity-100"
                                  }`}
                                />

                                {meta.unread && (
                                  <span
                                    aria-hidden="true"
                                    className={`absolute top-1/2 -translate-y-1/2 w-[7px] h-[7px] rounded-full bg-[var(--success)] transition-[left,right] duration-200 ease ${
                                      isMenuOpen
                                        ? isRtlTitle
                                          ? "left-[38px]"
                                          : "right-[38px]"
                                        : isRtlTitle
                                          ? "left-[10px] group-hover:left-[38px]"
                                          : "right-[10px] group-hover:right-[38px]"
                                    }`}
                                  />
                                )}

                                <div
                                  className={`absolute top-1/2 -translate-y-1/2 transition-all duration-200 ease ${
                                    isMenuOpen
                                      ? isRtlTitle
                                        ? "left-[4px] opacity-100 pointer-events-auto"
                                        : "right-[4px] opacity-100 pointer-events-auto"
                                      : isRtlTitle
                                        ? "left-[-14px] opacity-0 pointer-events-none group-hover:left-[4px] group-hover:opacity-100 group-hover:pointer-events-auto"
                                        : "right-[-14px] opacity-0 pointer-events-none group-hover:right-[4px] group-hover:opacity-100 group-hover:pointer-events-auto"
                                  }`}
                                >
                                  <MshDropdown
                                    align="end"
                                    itemClassName="text-[15px]"
                                    title={t("agent.actMoreOptions", "More Options")}
                                    onOpenChange={(open) => setOpenMenuId(open ? meta.id : null)}
                                    trigger={
                                      <button
                                        type="button"
                                        aria-label={t("agent.actMoreOptions", "More Options")}
                                        className={`w-[28px] h-[28px] flex items-center justify-center rounded-[10px] text-[var(--gray)] transition-colors duration-200 ease ${
                                          isMenuOpen
                                            ? "bg-[var(--shiny)]"
                                            : "hover:bg-[var(--focus)]"
                                        }`}
                                      >
                                        <MoreVerticalIcon width={16} height={16} />
                                      </button>
                                    }
                                    items={[
                                      {
                                        key: "star",
                                        label: meta.starred
                                          ? t("agent.unstar", "Remove from Starred")
                                          : t("agent.star", "Star"),
                                        icon: meta.starred ? (
                                          <NoStarIcon width={20} height={20} />
                                        ) : (
                                          <StarIcon width={20} height={20} />
                                        ),
                                        onClick: () => onToggleStar(meta.id),
                                      },
                                      {
                                        key: "unread",
                                        label: meta.unread
                                          ? t("agent.markRead", "Mark as read")
                                          : t("agent.markUnread", "Mark as unread"),
                                        icon: <HiddenIcon width={20} height={20} />,
                                        onClick: () => onMarkUnread(meta.id, !meta.unread),
                                      },
                                      {
                                        key: "rename",
                                        label: t("agent.rename", "Rename"),
                                        icon: <EditIcon width={20} height={20} />,
                                        onClick: () => {
                                          setRenamingId(meta.id);
                                          setRenameValue(meta.title);
                                        },
                                      },
                                      {
                                        key: "sep-delete",
                                        separator: true,
                                      },
                                      {
                                        key: "delete",
                                        label: t("agent.deleteChat", "Delete chat"),
                                        icon: <DeleteIcon width={20} height={20} />,
                                        variant: "destructive",
                                        onClick: () => setDeleteModalId(meta.id),
                                      },
                                    ]}
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {collapsed && <div className="flex-1" />}

        <div className={`shrink-0 pt-[10px] pb-[8px] flex flex-col gap-y-[6px] px-[8px]`}>
          <div
            className={`w-[80%] border-t border-[var(--border)] mx-auto ${collapsed ? "hidden" : undefined}`}
          />
          <MshTooltip
            label={t("settings.agentSettings", "Settings")}
            side="end"
            offset={6}
            disabled={!collapsed}
            className="w-full"
          >
            <button
              type="button"
              onClick={() => {
                navigate("/settings");
                onMobileClose?.();
              }}
              aria-label={t("settings.agentSettings", "Settings")}
              className={`w-full h-[36px] flex items-center rounded-[13px] transition-[background-color,padding,gap] duration-200 ease outline-none ${collapsed ? "gap-0 ps-[calc(50%-10px)] pe-0" : "gap-[8px] px-[8px]"} ${isSettings ? "bg-[var(--secondary-hover)]" : "hover:bg-[var(--focus)]"}`}
            >
              <GearIcon
                width={21}
                height={21}
                color="var(--primary)"
                className={`shrink-0 transition-[color,margin-inline-start] duration-200 ease ${collapsed ? "-ms-[1px]" : "ms-0"}`}
              />
              <span className={`text-[15px] font-[500] text-[var(--black)] truncate ${textCls}`}>
                {t("settings.agentSettings", "Settings")}
              </span>
            </button>
          </MshTooltip>
        </div>
      </aside>

      <MshModal
        isOpen={!!deleteModalId}
        onClose={() => setDeleteModalId(null)}
        title={t("agent.deleteChatConfirmTitle", "Delete Chat")}
        footer={
          <div className="flex items-center justify-end gap-[6px] px-[20px] pb-[20px]">
            <button
              onClick={() => setDeleteModalId(null)}
              className="w-auto h-[32px] px-[8px] rounded-[10px] bg-[var(--hover)] border border-[var(--focus)] text-[14px] font-[500] text-[var(--black)] hover:bg-[var(--focus)] transition-colors"
            >
              {t("common.cancel", "Cancel")}
            </button>
            <button
              onClick={() => {
                if (deleteModalId) {
                  onDelete(deleteModalId);
                  setDeleteModalId(null);
                }
              }}
              className="w-auto h-[32px] px-[8px] rounded-[10px] bg-[var(--error-background)] text-[var(--error-text)] text-[14px] font-[600] hover:bg-[var(--error-shade)] transition-colors shadow-sm"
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
    </>
  );
}

export default memo(ChatSidebar);
