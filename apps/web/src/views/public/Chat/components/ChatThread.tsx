import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../../../../contexts/AuthContext";
import { useTranslation } from "../../../../lib/i18n";
import type { Conversation } from "../../../../types/agent";
import type { SendOptions } from "../useAgent";
import AgentBlob from "./AgentBlob";
import ChatMessage from "./ChatMessage";
import ChatRetryFallback from "./ChatRetryFallback";

interface ChatThreadProps {
  conversation: Conversation;
  conversationId: string;
  conversationName: string;
  readOnly?: boolean;
  compact?: boolean;
  streaming: boolean;
  searchingWeb?: boolean;
  regeneratingMessageId?: string | null;
  regeneratingPhase?: "fading" | "streaming" | null;
  onRegenerate?: (messageId: string, options: SendOptions) => void;
  onNavigateVariant?: (messageId: string, index: number) => void;
  onEditMessage?: (messageId: string, newText: string, options: SendOptions) => void;
  onNavigatePromptBranch?: (messageId: string, index: number) => void;
  onRemoveQueued?: (messageId: string) => void;
  onSend?: (text: string, options?: SendOptions) => void;
  /** Re-sends the trailing user message that never got a reply  -  wired to the retry fallback shown in its place (see ChatRetryFallback). */
  onRetryLastMessage?: () => void;
  rateLimitedUntil?: number | null;
  onToast: () => void;
  scrollToMessageId?: string | null;
  onScrollComplete?: () => void;
  onAtBottomChange?: (atBottom: boolean) => void;
  onNearBottomChange?: (nearBottom: boolean) => void;
  scrollToBottomSignal?: number;
}

function RateLimitCountdown({ until }: { until: number }) {
  const { t } = useTranslation();
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.ceil((until - Date.now()) / 1000)));

  useEffect(() => {
    const tick = () => setSeconds(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [until]);

  if (seconds <= 0) return null;

  return (
    <div className="self-center bg-[var(--solid)] border border-[var(--border)] rounded-[14px] px-[14px] py-[8px] text-[13px] font-[500] text-[var(--gray)]">
      {t(
        "agent.rateLimited",
        "Too many requests in one minute. {{assistant}} will reply automatically once your limit renews in {{s}}s.",
        {
          s: seconds,
        },
      )}
    </div>
  );
}

export default function ChatThread({
  conversation,
  conversationId,
  conversationName,
  readOnly = false,
  compact = false,
  streaming,
  searchingWeb = false,
  regeneratingMessageId = null,
  regeneratingPhase = null,
  onRegenerate,
  onNavigateVariant,
  onEditMessage,
  onNavigatePromptBranch,
  onRemoveQueued,
  onSend,
  onRetryLastMessage,
  rateLimitedUntil,
  onToast,
  scrollToMessageId,
  onScrollComplete,
  onAtBottomChange,
  onNearBottomChange,
  scrollToBottomSignal,
}: ChatThreadProps) {
  const { showOrb } = useAuth().settings.appearance;
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const isAtBottomRef = useRef(true);
  const isNearBottomRef = useRef(true);
  const last = conversation.messages[conversation.messages.length - 1];

  const distanceFromBottom = useCallback(() => {
    const el = containerRef.current;
    if (!el) return 0;
    return el.scrollHeight - el.scrollTop - el.clientHeight;
  }, []);

  const checkAtBottom = useCallback(() => {
    if (!containerRef.current) return true;
    return distanceFromBottom() <= 100;
  }, [distanceFromBottom]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handler = () => {
      const atBottom = checkAtBottom();
      if (atBottom !== isAtBottomRef.current) {
        isAtBottomRef.current = atBottom;
        onAtBottomChange?.(atBottom);
      }
      const nearBottom = distanceFromBottom() <= 140;
      if (nearBottom !== isNearBottomRef.current) {
        isNearBottomRef.current = nearBottom;
        onNearBottomChange?.(nearBottom);
      }
    };
    el.addEventListener("scroll", handler, { passive: true });
    return () => el.removeEventListener("scroll", handler);
  }, [checkAtBottom, onAtBottomChange, distanceFromBottom, onNearBottomChange]);

  const scrollContainerToBottom = useCallback((smooth: boolean) => {
    const container = containerRef.current;
    if (!container) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: smooth ? "smooth" : "instant",
    });
  }, []);

  useEffect(() => {
    if (scrollToMessageId) return;
    if (!isAtBottomRef.current) return;
    scrollContainerToBottom(false);
  }, [
    conversation.messages.length,
    last?.content,
    last?.parts,
    scrollToMessageId,
    scrollContainerToBottom,
  ]);

  useEffect(() => {
    if (!scrollToBottomSignal) return;
    scrollContainerToBottom(true);
    isAtBottomRef.current = true;
    onAtBottomChange?.(true);
    isNearBottomRef.current = true;
    onNearBottomChange?.(true);
  }, [scrollToBottomSignal, onAtBottomChange, onNearBottomChange, scrollContainerToBottom]);

  useEffect(() => {
    if (!scrollToMessageId || !conversation.messages.length) return;
    const container = containerRef.current;
    const el = container?.querySelector(`[data-message-id="${scrollToMessageId}"]`);
    if (el && container) {
      const elRect = el.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      const targetScroll =
        container.scrollTop +
        (elRect.top - containerRect.top) -
        container.clientHeight / 2 +
        elRect.height / 2;
      container.scrollTo({ top: targetScroll, behavior: "smooth" });
      onScrollComplete?.();
    }
  }, [scrollToMessageId, conversation.messages.length, onScrollComplete]);

  return (
    <div
      ref={containerRef}
      className={`flex-1 overflow-y-auto overflow-x-hidden ${
        compact ? "pt-[8px]" : "pt-[62px] @max-[830px]/agent:pt-[72px]"
      }`}
      style={{ scrollbarWidth: "thin" }}
    >
      <div
        className={`relative w-full flex flex-col gap-[18px] chat-intro outline-none ${
          compact
            ? "px-[14px] pt-[10px] pb-[16px]"
            : "max-w-[820px] mx-auto px-[40px] pt-[80px] pb-[140px] @max-[830px]/agent:pb-[200px] @max-[700px]:pb-[230px] @max-[540px]:px-[20px]"
        }`}
      >
        {conversation.messages.map((m, i) => {
          const isRegeneratingThis = regeneratingMessageId === m.id;
          const isStreamingThis =
            streaming &&
            m.role === "assistant" &&
            (regeneratingMessageId ? isRegeneratingThis : i === conversation.messages.length - 1);

          return (
            <div key={m.id} data-message-id={m.id}>
              <ChatMessage
                message={m}
                readOnly={readOnly}
                streaming={isStreamingThis}
                busy={streaming}
                searching={isStreamingThis && searchingWeb}
                isRegenerating={isRegeneratingThis}
                regeneratingPhase={isRegeneratingThis ? regeneratingPhase : null}
                isLast={i === conversation.messages.length - 1}
                userPrompt={
                  m.role === "assistant"
                    ? conversation.messages[i - 1]?.content ||
                      conversation.messages[i - 1]?.pastedContents?.[0]?.text
                    : undefined
                }
                userPromptTimestamp={
                  m.role === "assistant"
                    ? (conversation.messages[i - 1]?.timestamp ?? m.timestamp)
                    : undefined
                }
                conversationId={conversationId}
                conversationName={conversationName}
                onToast={onToast}
                onRegenerate={onRegenerate}
                onNavigateVariant={onNavigateVariant}
                onEditMessage={onEditMessage}
                onNavigatePromptBranch={onNavigatePromptBranch}
                onRemoveQueued={onRemoveQueued}
                onSuggestionClick={onSend}
                nextAssistantMessageId={
                  m.role === "user" && conversation.messages[i + 1]?.role === "assistant"
                    ? conversation.messages[i + 1].id
                    : undefined
                }
                answeredWith={
                  m.role === "assistant" && conversation.messages[i + 1]?.role === "user"
                    ? conversation.messages[i + 1].content
                    : undefined
                }
              />
            </div>
          );
        })}
        {!readOnly && !streaming && onRetryLastMessage && last?.role === "user" && !last.queued ? (
          <ChatRetryFallback onRetry={onRetryLastMessage} />
        ) : null}
        {rateLimitedUntil ? <RateLimitCountdown until={rateLimitedUntil} /> : null}
        {showOrb && (
          <div className="flex justify-start mt-[12px]">
            <AgentBlob hidden={streaming} />
          </div>
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
