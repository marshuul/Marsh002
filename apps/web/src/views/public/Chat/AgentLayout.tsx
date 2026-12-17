import { PanelLeft } from "lucide-react";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AiMenuIcon, BottomIcon, CreateIcon, TemporaryIcon } from "../../../assets/icons";
import { AgentLogo } from "../../../components/logo/AgentLogo";
import ProviderLogo from "../../../components/logo/ProviderLogo";
import { agentCandyAnchorStore } from "../../../components/ui/candyBar/agentCandyAnchor";
import { candyBarState } from "../../../components/ui/candyBar/candyBarState";
import { MshDropdown, type MshDropdownItem } from "../../../components/ui/MshDropdown";
import MshTooltip from "../../../components/ui/MshTooltip";
import { useAgentLayout } from "../../../contexts/AgentLayoutContext";
import { AgentOutletContext } from "../../../contexts/AgentOutletContext";
import { ArchiveProvider } from "../../../contexts/ArchiveContext";
import { useAuth } from "../../../contexts/AuthContext";
import { useAgentWebSearch } from "../../../hooks/useAgentWebSearch";
import { useMaxViewportWidth } from "../../../hooks/useMaxViewportWidth";
import { useTranslation } from "../../../lib/i18n";
import { providerLabel, WEB_SEARCH_PROVIDERS } from "../../../lib/providers";
import { fetchSessionPolicy } from "../../../services/agent";
import type { ModelChoice, ProviderId } from "../../../types/agent";
import { useAgentData } from "./AgentDataContext";
import ChatSidebar from "./components/ChatSidebar";
import ChatTitle from "./components/ChatTitle";
import { dragDropState } from "./lib/dragDropState";

export default function AgentLayout({ children }: { children?: React.ReactNode }) {
  const { t } = useTranslation();
  const { assistantName, settingsVersion } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const {
    agentSidebarCollapsed,
    setAgentSidebarCollapsed,
    agentSidebarWidth,
    setAgentSidebarWidth,
  } = useAgentLayout();

  const agentData = useAgentData();
  const {
    index,
    isChatIndexLoading,
    activeId,
    activeConversation,
    generatingTitleForId,
    isTemporary,
    temporaryConversation,
    startTemporaryChat,
    endTemporaryChat,
    newChat,
    selectConversation,
    remove,
    toggleStar,
    markUnread,
    rename,
  } = agentData;

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [modelBtnBounce, setModelBtnBounce] = useState(0);
  const isTemporaryChatLabelHidden = useMaxViewportWidth(1023);

  const [selectedModel, setSelectedModel] = useState<ModelChoice>("default");
  const { webSearchEnabled, toggleWebSearch } = useAgentWebSearch();
  const [availableProviders, setAvailableProviders] = useState<ProviderId[]>([]);
  const [defaultProvider, setDefaultProvider] = useState<ProviderId>("anthropic");

  // Re-read after every settings change: a new API key makes its provider pickable.
  useEffect(() => {
    let active = true;
    void fetchSessionPolicy()
      .then((policy) => {
        if (!active) return;
        setAvailableProviders(policy.availableProviders);
        setDefaultProvider(policy.defaultProvider);
        setSelectedModel((current) =>
          current === "default" || policy.availableProviders.includes(current)
            ? current
            : "default",
        );
      })
      .catch(() => {
        if (active) setSelectedModel("default");
      });
    return () => {
      active = false;
    };
  }, [settingsVersion]);

  const selectModel = (id: ModelChoice) => setSelectedModel(id);

  const activeProvider = selectedModel === "default" ? defaultProvider : selectedModel;
  const activeModelLabel =
    activeProvider === defaultProvider ? assistantName : providerLabel(activeProvider);
  const modelItems = useMemo<MshDropdownItem[]>(
    () => [
      {
        key: "default",
        label: t("agent.providerDefault"),
        active: selectedModel === "default",
        onClick: () => selectModel("default"),
        icon: <AgentLogo className="w-[22px] h-[22px]" />,
      },
      ...availableProviders
        .filter((id) => id !== defaultProvider)
        .map((id) => ({
          key: id,
          label: providerLabel(id),
          active: selectedModel === id,
          onClick: () => selectModel(id),
          icon: <ProviderLogo id={id} />,
        })),
    ],
    [t, selectedModel, availableProviders, defaultProvider],
  );

  const handleToast = useCallback(() => {
    candyBarState.show({
      message: t("agent.toastFeedback"),
      closeLabel: t("common.close"),
    });
  }, [t]);

  const [scrollTarget, setScrollTarget] = useState<string | null>(null);
  const [focusInputSignal] = useState(0);

  const hasMessages = !!activeConversation && activeConversation.messages.length > 0;

  const showChatTitle =
    activeConversation !== null && hasMessages && !isTemporary && pathname === "/";

  const isEmptyState = !activeConversation && pathname === "/";
  const showTemporaryToggle = !hasMessages || isTemporary || pathname !== "/";

  const handleMobileSidebarClose = useCallback(() => setMobileSidebarOpen(false), []);

  const handleToggleAgentSidebar = useCallback(() => {
    setAgentSidebarCollapsed((collapsed) => !collapsed);
  }, [setAgentSidebarCollapsed]);

  const handleToggleMobileSidebar = useCallback(() => {
    setMobileSidebarOpen((open) => !open);
  }, []);

  const handleNewChat = useCallback(() => {
    newChat();
    navigate("/");
    setMobileSidebarOpen(false);
  }, [newChat, navigate]);

  const handleSearchChats = useCallback(() => {
    navigate("/chats");
    setMobileSidebarOpen(false);
  }, [navigate]);

  const handleArchives = useCallback(() => {
    navigate("/archives");
    setMobileSidebarOpen(false);
  }, [navigate]);

  const handleSelect = useCallback(
    (id: string) => {
      selectConversation(id);
      navigate("/");
      setMobileSidebarOpen(false);
    },
    [selectConversation, navigate],
  );

  const dragCounterRef = useRef(0);

  const isFileDrag = useCallback((e: React.DragEvent) => {
    const types = e.dataTransfer?.types;
    return !!types && Array.from(types).includes("Files");
  }, []);

  const handleDragEnter = useCallback(
    (e: React.DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      dragCounterRef.current += 1;
      dragDropState.setDragging(true);
    },
    [isFileDrag],
  );

  const handleDragOver = useCallback(
    (e: React.DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
    },
    [isFileDrag],
  );

  const handleDragLeave = useCallback(
    (e: React.DragEvent) => {
      if (!isFileDrag(e)) return;
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
      if (dragCounterRef.current === 0) dragDropState.setDragging(false);
    },
    [isFileDrag],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      dragCounterRef.current = 0;
      dragDropState.setDragging(false);
      const files = Array.from(e.dataTransfer.files ?? []);
      if (files.length > 0) dragDropState.dispatchDrop(files);
    },
    [isFileDrag],
  );

  useEffect(() => {
    const reset = () => {
      dragCounterRef.current = 0;
      dragDropState.setDragging(false);
    };
    window.addEventListener("drop", reset);
    window.addEventListener("dragend", reset);
    return () => {
      window.removeEventListener("drop", reset);
      window.removeEventListener("dragend", reset);
      reset();
    };
  }, []);

  return (
    <ArchiveProvider>
      <div
        className="@container/agent relative flex h-full overflow-hidden"
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <ChatSidebar
          index={index}
          isChatIndexLoading={isChatIndexLoading}
          activeId={activeId}
          collapsed={agentSidebarCollapsed}
          width={agentSidebarWidth}
          mobileOpen={mobileSidebarOpen}
          onMobileClose={handleMobileSidebarClose}
          generatingTitleForId={generatingTitleForId}
          isEmptyState={isEmptyState}
          onToggle={handleToggleAgentSidebar}
          onResize={setAgentSidebarWidth}
          onNewChat={handleNewChat}
          onSearchChats={handleSearchChats}
          onArchives={handleArchives}
          onSelect={handleSelect}
          onDelete={remove}
          onToggleStar={toggleStar}
          onMarkUnread={markUnread}
          onRename={rename}
          isTemporary={isTemporary}
          temporaryConversation={temporaryConversation}
          onResumeTemporary={startTemporaryChat}
          onEndTemporary={endTemporaryChat}
        />

        <div className="@container flex-1 flex flex-col min-w-0 relative">
          <div
            ref={(node) => agentCandyAnchorStore.set(node)}
            className="absolute inset-x-0 top-[20px] z-[10060] flex flex-col items-center gap-[12px] pointer-events-none [@media(max-width:600px)]:top-[70px]"
          />
          <div className="absolute inset-0 flex flex-col">
            <AgentOutletContext.Provider
              value={{
                onToast: handleToast,
                scrollToMessageId: scrollTarget,
                onScrollComplete: () => setScrollTarget(null),
                focusInputSignal,
                selectedModel,
                webSearchAvailable: WEB_SEARCH_PROVIDERS.has(activeProvider),
                webSearchEnabled,
                onSelectModel: selectModel,
                onToggleWebSearch: toggleWebSearch,
              }}
            >
              {children}
            </AgentOutletContext.Provider>
          </div>

          <div
            aria-hidden="true"
            className={`absolute top-0 left-0 right-0 h-[70px] pointer-events-none z-10 transition-opacity duration-300 ${
              isEmptyState ? "opacity-0" : "opacity-100"
            }`}
            style={{
              background: "linear-gradient(to bottom, var(--white) 0%, transparent 100%)",
            }}
          />

          <div className="absolute top-0 left-0 right-0 h-[60px] flex items-center justify-between px-[16px] z-20 pointer-events-none">
            <div className="min-w-0 items-center flex gap-[4px] p-[4px] bg-[var(--white)] rounded-[16px] pointer-events-auto">
              <div className="hidden @max-[830px]/agent:flex">
                <button
                  type="button"
                  onClick={handleToggleMobileSidebar}
                  aria-label={t("agent.expand")}
                  className="w-[32px] h-[32px] items-center justify-center flex rounded-[10px] bg-transparent hover:bg-[var(--secondary-focus)]"
                >
                  <AiMenuIcon color="var(--primary)" width={19} height={19} />
                </button>
              </div>
              {showChatTitle && (
                <ChatTitle
                  key={activeConversation.id}
                  title={activeConversation.title}
                  generating={generatingTitleForId === activeConversation.id}
                  onRename={(title) => void rename(activeConversation.id, title)}
                />
              )}
              {availableProviders.length > 1 && (
                <div className="@max-[700px]:hidden">
                  <MshDropdown
                    title={t("agent.provider")}
                    align="start"
                    items={modelItems}
                    trigger={(isOpen) => (
                      <button
                        key={modelBtnBounce}
                        type="button"
                        onPointerDown={() => setModelBtnBounce((n) => n + 1)}
                        className={`no-click-effect model-btn-click-bounce h-[32px] flex items-center gap-[6px] px-[10px] rounded-[12px] transition-all duration-150 ${
                          isOpen
                            ? "bg-[var(--secondary-focus)]"
                            : "hover:bg-[var(--secondary-hover)]"
                        }`}
                      >
                        <p className="text-[16px] text-[var(--black)] font-[500]">
                          {activeModelLabel}
                        </p>
                        <BottomIcon
                          color="var(--text)"
                          width={22}
                          height={22}
                          className={`transition-transform duration-200 ${
                            isOpen ? "rotate-180" : "rotate-0"
                          }`}
                        />
                      </button>
                    )}
                  />
                </div>
              )}
            </div>

            <div className="shrink-0 flex items-center gap-[6px] bg-[var(--white)] rounded-[16px] p-[4px] pointer-events-auto">
              <MshTooltip label={t("agent.newChat", "New Chat")}>
                <button
                  type="button"
                  onClick={handleNewChat}
                  aria-label={t("agent.newChat", "New Chat")}
                  className="w-[32px] h-[32px] items-center justify-center flex rounded-[12px] hover:bg-[var(--secondary-focus)]"
                >
                  <CreateIcon color="var(--black)" width={18} height={18} />
                </button>
              </MshTooltip>

              {showTemporaryToggle && (
                <MshTooltip
                  label={t("agent.temporaryChat", "Temporary Chat")}
                  disabled={!isTemporaryChatLabelHidden}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (isTemporary) {
                        endTemporaryChat();
                        return;
                      }
                      const isFreshSession = !temporaryConversation;
                      startTemporaryChat();
                      if (pathname !== "/") {
                        navigate("/");
                      }
                      if (isFreshSession) {
                        candyBarState.show({
                          message: t(
                            "agent.temporaryNotice",
                            "This conversation won't be saved, it's private, it will be erased on refresh!",
                          ),
                          closeLabel: t("common.close"),
                        });
                      }
                    }}
                    className={`h-[32px] px-[8px] flex items-center gap-[8px] rounded-[12px] text-[14px] font-[500] transition-colors ${
                      isTemporary
                        ? "bg-[var(--secondary-hover)] text-[var(--primary)]"
                        : "text-[var(--black)] hover:bg-[var(--secondary-focus)]"
                    }`}
                  >
                    <TemporaryIcon
                      color={isTemporary ? "var(--primary)" : "var(--black)"}
                      width={18}
                      height={18}
                    />
                    <span className="hidden @[1024px]:inline">
                      {t("agent.temporaryChat", "Temporary Chat")}
                    </span>
                  </button>
                </MshTooltip>
              )}
            </div>
          </div>
        </div>
      </div>
    </ArchiveProvider>
  );
}
