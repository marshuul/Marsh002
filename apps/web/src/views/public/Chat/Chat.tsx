import { ArrowUp } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChatIcon } from "../../../assets/icons";
import { useAgentOutlet } from "../../../contexts/AgentOutletContext";
import { useAuth } from "../../../contexts/AuthContext";
import { useTranslation } from "../../../lib/i18n";
import { useAgentData } from "./AgentDataContext";
import AgentBlur from "./components/AgentBlur";
import ChatInput from "./components/ChatInput";
import ChatThread from "./components/ChatThread";
import EmptyState from "./components/EmptyState";
import { MAX_QUEUED_MESSAGES } from "./useAgent";

export default function Chat() {
  const { t } = useTranslation();
  const {
    onToast,
    scrollToMessageId,
    onScrollComplete,
    focusInputSignal,
    selectedModel,
    webSearchEnabled,
  } = useAgentOutlet();
  const {
    activeConversation,
    streaming,
    searchingWeb,
    regeneratingMessageId,
    regeneratingPhase,
    error,
    rateLimitedUntil,
    queuedCount,
    send,
    removeQueuedMessage,
    regenerate,
    selectVariant,
    editMessage,
    selectPromptBranch,
    abort,
    retryLastMessage,
    isTemporary,
  } = useAgentData();
  const { appearance } = useAuth().settings;

  const [atBottom, setAtBottom] = useState(true);
  const [nearBottom, setNearBottom] = useState(true);
  const [scrollSignal, setScrollSignal] = useState(0);

  const handleAtBottomChange = useCallback((val: boolean) => {
    setAtBottom(val);
  }, []);

  const handleNearBottomChange = useCallback((val: boolean) => {
    setNearBottom(val);
  }, []);

  const scrollToBottom = useCallback(() => {
    setScrollSignal((s) => s + 1);
  }, []);

  const sendSuggestion = useCallback(
    (text: string) => {
      send(text, {
        modelId: selectedModel,
        webSearch: webSearchEnabled,
      });
    },
    [send, selectedModel, webSearchEnabled],
  );

  const hasMessages = !!activeConversation && activeConversation.messages.length > 0;

  const wasEmptyRef = useRef(!hasMessages);
  const chatJustStarted = wasEmptyRef.current && hasMessages;
  useEffect(() => {
    wasEmptyRef.current = !hasMessages;
  }, [hasMessages]);

  const chatTitle =
    activeConversation?.title &&
    activeConversation.title !== t("agent.newChat", "New Chat") &&
    activeConversation.title !== "New Chat"
      ? `${activeConversation.title} - Marsh002`
      : "Marsh002";

  useEffect(() => {
    document.title = chatTitle;
  }, [chatTitle]);

  return (
    <div className="page flex-1 flex flex-col min-h-0">
      {activeConversation ? (
        <>
          {hasMessages ? (
            <ChatThread
              key={activeConversation.id}
              conversation={activeConversation}
              conversationId={activeConversation.id}
              conversationName={activeConversation.title || ""}
              streaming={streaming}
              searchingWeb={searchingWeb}
              regeneratingMessageId={regeneratingMessageId}
              regeneratingPhase={regeneratingPhase}
              onRegenerate={regenerate}
              onNavigateVariant={selectVariant}
              onEditMessage={editMessage}
              onNavigatePromptBranch={selectPromptBranch}
              onRemoveQueued={removeQueuedMessage}
              onSend={sendSuggestion}
              onRetryLastMessage={() =>
                retryLastMessage({
                  modelId: selectedModel,
                  webSearch: webSearchEnabled,
                })
              }
              rateLimitedUntil={rateLimitedUntil}
              onToast={onToast}
              scrollToMessageId={scrollToMessageId}
              onScrollComplete={onScrollComplete}
              onAtBottomChange={handleAtBottomChange}
              onNearBottomChange={handleNearBottomChange}
              scrollToBottomSignal={scrollSignal}
            />
          ) : (
            <div className="flex-1 pt-[40px] @max-[830px]/agent:pt-[72px]">
              <div className="max-w-[820px] mx-auto w-full items-start justify-start flex gap-[8px] px-[40px] pt-[80px] @max-[540px]:px-[20px]">
                <ChatIcon width={21} height={21} className="text-[var(--gray)] mt-[3px]" />
                <p className="w-full max-w-[420px] text-left rtl:text-right text-[16px] font-[500] text-[var(--gray)]">
                  {t(
                    "agent.emptyConversationNotice",
                    "This conversation is empty. Send a message to continue.",
                  )}
                </p>
              </div>
            </div>
          )}

          <div
            className="shrink-0 h-[60px] -mt-[60px] pointer-events-none relative z-[6] transition-opacity duration-300 ease-in-out"
            style={{
              opacity: nearBottom ? 0 : 0.9,
              background:
                "radial-gradient(ellipse 85% 140% at 50% 100%, var(--white) 0%, var(--white) 38%, transparent 78%)",
            }}
          />
          <div className="shrink-0 px-[16px] pb-[8px] @max-[830px]/agent:fixed @max-[830px]/agent:bottom-0 @max-[830px]/agent:inset-x-0 @max-[830px]/agent:px-[20px] @max-[830px]/agent:pb-[10px] @max-[830px]/agent:pt-[8px] @max-[830px]/agent:bg-[var(--bg,var(--white))] @max-[830px]/agent:z-[40]">
            <div className="relative max-w-[760px] mx-auto w-full @max-[830px]/agent:max-w-none">
              <div
                className="absolute left-1/2 -translate-x-1/2 z-10"
                style={{ bottom: "calc(100% + 10px)" }}
              >
                <button
                  type="button"
                  onClick={scrollToBottom}
                  aria-label={t("agent.scrollToBottom", "Scroll to bottom")}
                  className="w-[46px] h-[34px] rounded-full bg-[var(--solid)] border border-[var(--border)] shadow-md flex items-center justify-center transition-all duration-200 ease-out hover:pt-[10px] overflow-hidden"
                  style={{
                    opacity: atBottom ? 0 : 1,
                    transform: `scale(${atBottom ? 0.96 : 1})`,
                    pointerEvents: atBottom ? "none" : "auto",
                  }}
                >
                  {streaming && (
                    <span
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background: "linear-gradient(transparent, var(--color))",
                        animation: "scrollBtnGlow 600ms ease-in-out infinite alternate",
                      }}
                    />
                  )}
                  <ArrowUp
                    className="relative z-[1] w-[20px] h-[20px] rotate-[-180deg]"
                    color="var(--primary)"
                  />
                </button>
              </div>
              {appearance.thinkingGlow && (
                <AgentBlur
                  active={streaming}
                  sinkBottom
                  visible={streaming}
                  grayscale={isTemporary}
                />
              )}
              {error && (
                <p className="text-[14px] text-[var(--error-text)] mb-[8px] text-center">{error}</p>
              )}
              <ChatInput
                onSend={send}
                queueFull={queuedCount >= MAX_QUEUED_MESSAGES}
                streaming={streaming}
                onAbort={abort}
                draftKey={activeConversation.id}
                isTemporary={isTemporary}
                focusSignal={focusInputSignal}
                chatJustStarted={chatJustStarted}
              />
              <div
                className="grid transition-[grid-template-rows] duration-300 ease-in-out overflow-hidden"
                style={{ gridTemplateRows: nearBottom ? "1fr" : "0fr" }}
              >
                <div className="min-h-0 overflow-hidden">
                  <p
                    className="text-center text-[12px] font-[500] text-[var(--black)] mt-[8px] transition-opacity duration-300 ease-in-out @max-[415px]:w-[300px] @max-[415px]:mx-auto"
                    style={{ opacity: nearBottom ? 1 : 0 }}
                  >
                    <span className="@max-[500px]:hidden">{t("agent.aiDisclaimer")}</span>
                    <span className="hidden @max-[500px]:inline">
                      {t("agent.aiDisclaimerShort")}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <EmptyState onSend={send} />
          {error && (
            <p className="text-[14px] text-[var(--error-text)] mb-[20px] text-center">{error}</p>
          )}
        </>
      )}
    </div>
  );
}
