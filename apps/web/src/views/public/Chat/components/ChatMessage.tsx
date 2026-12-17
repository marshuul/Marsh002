import { Check } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  ArchiveIcon,
  BadIcon,
  BottomIcon,
  CloseIcon,
  CopyIcon,
  DdownloadIcon,
  EditIcon,
  InfoIcon,
  LikeIcon,
  MoreIcon,
  ResetIcon,
  SearchIcon,
  SparkIcon,
} from "../../../../assets/icons";
import IconSwitch from "../../../../components/ui/IconSwitch";
import Markdown from "../../../../components/ui/Markdown";
import { MshDropdown } from "../../../../components/ui/MshDropdown";
import MshTooltip from "../../../../components/ui/MshTooltip";
import { useAgentOutlet } from "../../../../contexts/AgentOutletContext";
import { useArchive } from "../../../../contexts/ArchiveContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { useTouchScreen } from "../../../../hooks/useTouchScreen";
import { chatBidiProps } from "../../../../lib/bidi";
import {
  CHAT_MIXED_FONT_CLASS,
  resolveChatArabicFontClassName,
  resolveChatFontClassName,
  resolveChatFontSizeClassName,
  resolveChatLinkColorValue,
  resolveChatSuggestionColorValue,
} from "../../../../lib/chatFont";
import { useTranslation } from "../../../../lib/i18n";
import { resolveSkillData } from "../../../../lib/skillComponents";
import { submitFeedback } from "../../../../services/agentFeedback";
import type { ConversationMessage, PastedContent } from "../../../../types/agent";
import AgentResponseBody from "./AgentResponseBody";
import EditMessageComposer from "./EditMessageComposer";
import ResponseDetailsModal from "./ResponseDetailsModal";

function safeCitationUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
  } catch {
    return null;
  }
}

import { candyBarState } from "../../../../components/ui/candyBar/candyBarState";
import MshScrollRow from "../../../../components/ui/MshScrollRow";
import { useMessageImages } from "../../../../lib/images";
import { EMPTY_PASTED_CONTENT, randomPasteFilename } from "../lib/pasteDetection";
import type { SendOptions } from "../useAgent";
import DislikeFeedbackModal from "./DislikeFeedbackModal";
import ImageAttachmentBlock from "./ImageAttachmentBlock";
import PastedContentModal from "./PastedContentModal";
import PastedContentRow from "./PastedContentRow";

interface ChatMessageProps {
  message: ConversationMessage;
  readOnly?: boolean;
  streaming?: boolean;
  busy?: boolean;
  searching?: boolean;
  isRegenerating?: boolean;
  regeneratingPhase?: "fading" | "streaming" | null;
  isLast?: boolean;
  userPrompt?: string;
  userPromptTimestamp?: number;
  conversationId?: string;
  conversationName?: string;
  onToast: () => void;
  onRegenerate?: (messageId: string, options: SendOptions) => void;
  onNavigateVariant?: (messageId: string, index: number) => void;
  onEditMessage?: (messageId: string, newText: string, options: SendOptions) => void;
  onNavigatePromptBranch?: (messageId: string, index: number) => void;
  nextAssistantMessageId?: string;
  answeredWith?: string;
  onRemoveQueued?: (messageId: string) => void;
  onSuggestionClick?: (text: string) => void;
}

const USER_BUBBLE_LINE_HEIGHT = 16 * 1.4;
const USER_BUBBLE_MAX_LINES = 9;
const USER_BUBBLE_MAX_HEIGHT = USER_BUBBLE_LINE_HEIGHT * USER_BUBBLE_MAX_LINES;

function ShimmerStatus({ icon, phrase: fixedPhrase }: { icon: React.ReactNode; phrase?: string }) {
  const { thinkingWords } = useAuth().settings.appearance;
  // Picked once, so the phrase doesn't change in the middle of a reply.
  const phrase = useRef(
    fixedPhrase ?? thinkingWords[Math.floor(Math.random() * thinkingWords.length)],
  ).current;
  return (
    <div className="flex items-center gap-[8px] py-[6px]" dir="ltr">
      <span
        className="w-[18px] shrink-0"
        style={{ animation: "iconPulse 2.5s ease-in-out infinite" }}
      >
        {icon}
      </span>
      <p className="shimmer-text text-[16px] font-[500]">{phrase}</p>
    </div>
  );
}

function formatTime(ts: number, lang: string): string {
  const d = new Date(ts);
  if (lang === "en") {
    return d.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  }
  return d.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/** Full date + time for the timestamp tooltip, e.g. "Jul 18, 2026, 12:09 PM". */
function formatFullDate(ts: number): string {
  return new Date(ts).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

interface ActionBtnProps {
  icon: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  active?: boolean;
  locked?: boolean;
  tooltip?: string;
}

function ActionBtn({
  icon,
  onClick,
  disabled = false,
  active = false,
  locked = false,
  tooltip,
}: ActionBtnProps) {
  const isInert = disabled || locked;

  let colorClass: string;
  let cursorClass: string;

  if (locked && active) {
    colorClass = "text-[var(--color)]";
    cursorClass = "cursor-not-allowed";
  } else if (locked && !active) {
    colorClass = "text-[var(--gray)] opacity-30";
    cursorClass = "cursor-not-allowed";
  } else if (disabled) {
    colorClass = "text-[var(--gray)] opacity-40";
    cursorClass = "cursor-not-allowed";
  } else if (active) {
    colorClass = "text-[var(--color)]";
    cursorClass = "hover:bg-[var(--border)] cursor-pointer";
  } else {
    colorClass = "text-[var(--gray)]";
    cursorClass = "hover:bg-[var(--border)] cursor-pointer";
  }

  const btn = (
    <button
      onClick={isInert ? undefined : onClick}
      disabled={isInert}
      className={`outline-none w-[30px] h-[30px] rounded-[9px] flex items-center justify-center transition-colors duration-150 ${colorClass} ${cursorClass}`}
    >
      {icon}
    </button>
  );

  if (!tooltip) return btn;
  return <MshTooltip label={tooltip}>{btn}</MshTooltip>;
}

function ChatMessage({
  message,
  readOnly = false,
  streaming,
  busy,
  searching,
  isRegenerating,
  regeneratingPhase,
  isLast,
  userPrompt,
  userPromptTimestamp,
  conversationId = "",
  conversationName = "",
  onToast,
  onRegenerate,
  onNavigateVariant,
  onEditMessage,
  onNavigatePromptBranch,
  nextAssistantMessageId,
  answeredWith,
  onRemoveQueued,
  onSuggestionClick,
}: ChatMessageProps) {
  const { t, i18n } = useTranslation();
  const isTouch = useTouchScreen();
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const { userProfile } = useAuth();
  const chatFontClassName = `${resolveChatFontClassName(userProfile?.agentChatFont)} ${resolveChatFontSizeClassName(userProfile?.agentChatFontSize)} ${resolveChatArabicFontClassName(userProfile?.agentChatArabicFont)} ${CHAT_MIXED_FONT_CLASS}`;
  const chatColorVars = {
    "--link-color": resolveChatLinkColorValue(userProfile?.agentChatLinkColor),
    "--suggestion-color": resolveChatSuggestionColorValue(userProfile?.agentChatSuggestionColor),
  } as React.CSSProperties;
  const { archivedIds, toggleArchive } = useArchive();
  const { selectedModel, webSearchEnabled } = useAgentOutlet();
  const isUser = message.role === "user";
  const isArchived = archivedIds.has(message.id);

  const [isEditing, setIsEditing] = useState(false);
  const [userCopied, setUserCopied] = useState(false);
  const [aiCopied, setAiCopied] = useState(false);
  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [userExpanded, setUserExpanded] = useState(false);
  const [userOverflowing, setUserOverflowing] = useState(false);
  const [openPasteId, setOpenPasteId] = useState<string | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const userContentRef = useRef<HTMLDivElement>(null);
  const images = useMessageImages(message.images);

  const feedbackLocked = liked || disliked;

  function copyText(text: string, setFn: (v: boolean) => void) {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setFn(true);
        setTimeout(() => setFn(false), 1500);
      })
      .catch(() => {
        candyBarState.show({
          message: t(
            "agent.copyFailed",
            "We couldn't copy that. Try selecting the text and copying it by hand.",
          ),
          closeLabel: t("common.close"),
        });
      });
  }

  function handleDownloadPastedContent(item: PastedContent) {
    try {
      const blob = new Blob([item.text], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = randomPasteFilename();
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      candyBarState.show({
        message: t("agent.downloadFailed", "We couldn't download that file. Please try again."),
        closeLabel: t("common.close"),
      });
    }
  }

  function handleSearchGoogle() {
    const q = encodeURIComponent(userPrompt || message.content);
    window.open(`https://www.google.com/search?q=${q}`, "_blank", "noopener,noreferrer");
  }

  function handleDownloadTxt() {
    try {
      const blob = new Blob([message.content], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "response.txt";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      candyBarState.show({
        message: t("agent.downloadFailed", "We couldn't download that file. Please try again."),
        closeLabel: t("common.close"),
      });
    }
  }

  function handleLike() {
    if (feedbackLocked) return;
    setLiked(true);
    onToast();
    void submitFeedback({
      messageId: message.id,
      type: "like",
      prompt: userPrompt ?? "",
      response: message.content,
      timestamp: Date.now(),
    }).catch((e) => console.warn("[chat] feedback write failed:", e));
  }

  function openDislikeModal() {
    if (feedbackLocked) return;
    setModalOpen(true);
  }

  function handleModalSubmit(categories: string[], comment: string) {
    setDisliked(true);
    setLiked(false);
    setModalOpen(false);
    onToast();
    void submitFeedback({
      messageId: message.id,
      type: "dislike",
      prompt: userPrompt ?? "",
      response: message.content,
      categories,
      comment,
      timestamp: Date.now(),
    }).catch((e) => console.warn("[chat] feedback write failed:", e));
  }

  function handleModalSkip() {
    setModalOpen(false);
    onToast();
  }

  useEffect(() => {
    if (!isUser) return;
    const el = userContentRef.current;
    if (!el) return;
    setUserOverflowing(el.scrollHeight > USER_BUBBLE_MAX_HEIGHT + 1);
  }, [isUser, message.content]);

  const lang = i18n.language;
  const formattedTime = formatTime(message.timestamp, lang);

  const resolvedSkillData = useMemo(
    () => resolveSkillData(message),
    [message.skillData, message.parts],
  );

  // ── User message ────────────────────────────────────────────────────────────
  if (isUser) {
    const ubp = chatBidiProps(message.content);
    const isRTLMsg = ubp.dir === "rtl";
    const activeBranchIndex = message.activeBranchIndex ?? 0;
    const hasBranches = !!message.promptBranches && message.promptBranches.length > 1;
    const pastedContents = message.pastedContents ?? [];
    const hasPastedContent = pastedContents.length > 0;
    const hasImages = images.length > 0;
    const hasBubbleText = !!message.content;
    // Sent messages use a stable physical placement: Arabic-majority content
    // starts on the left, while English and French content ends on the right.
    // This must not depend on the direction of the page around the conversation.
    const bubblePositionClass = isRTLMsg ? "justify-start" : "justify-end";
    const isQueued = !!message.queued;

    const copyCombined = () => {
      const parts = [...pastedContents.map((p) => p.text), message.content || undefined].filter(
        (v): v is string => !!v,
      );
      copyText(parts.join("\n\n"), setUserCopied);
    };

    const imagesRow = hasImages ? (
      <MshScrollRow align={isRTLMsg ? "start" : "end"}>
        {images.map((img, imgIndex) => (
          <ImageAttachmentBlock
            key={img.id}
            name={img.name}
            dataUrl={img.dataUrl}
            missing={img.missing}
            siblings={images}
            index={imgIndex}
          />
        ))}
      </MshScrollRow>
    ) : null;

    const pastedRow = hasPastedContent ? (
      <MshScrollRow align={isRTLMsg ? "start" : "end"}>
        <PastedContentRow
          items={pastedContents}
          variant="sent"
          onOpen={(id) => setOpenPasteId(id)}
          onDownload={handleDownloadPastedContent}
        />
      </MshScrollRow>
    ) : null;

    const openItem = pastedContents.find((p) => p.id === openPasteId) ?? null;

    const pastedModal = hasPastedContent ? (
      <PastedContentModal
        isOpen={!!openItem}
        onClose={() => setOpenPasteId(null)}
        data={openItem ?? EMPTY_PASTED_CONTENT}
        readOnly
      />
    ) : null;

    if (isEditing) {
      return (
        <div dir={ubp.dir} className="w-full flex flex-col items-stretch text-start gap-[8px]">
          {imagesRow && <div className="w-full max-w-[80%]">{imagesRow}</div>}
          {pastedRow && <div className="w-full max-w-[80%]">{pastedRow}</div>}
          <div className="w-full flex">
            <EditMessageComposer
              initialValue={message.content}
              onCancel={() => setIsEditing(false)}
              onSave={(text) => {
                setIsEditing(false);
                onEditMessage?.(message.id, text, {
                  modelId: selectedModel,
                  webSearch: webSearchEnabled,
                });
              }}
            />
          </div>
          {pastedModal}
        </div>
      );
    }

    return (
      <>
        {/* Keep this positioning rail LTR so start and end always mean the
            physical left and right edges, independent of the page language. */}
        <div dir="ltr" className={`w-full flex group/user text-start ${bubblePositionClass}`}>
          <div dir={ubp.dir} className="flex items-center max-w-[80%]">
            {/* Every row sizes itself, so wide attachments never stretch the bubble. */}
            <div
              className={`flex flex-col gap-[8px] min-w-0 ${isRTLMsg ? "items-start" : "items-end"}`}
            >
              {imagesRow}
              {pastedRow}
              <div
                className={`flex flex-col gap-[4px] w-full ${isRTLMsg ? "items-start" : "items-end"}`}
              >
                {hasBubbleText && (
                  <div className="relative max-w-full">
                    <div
                      ref={userContentRef}
                      dir={ubp.dir}
                      style={
                        userOverflowing && !userExpanded
                          ? {
                              maxHeight: USER_BUBBLE_MAX_HEIGHT - 4,
                              overflow: "hidden",
                            }
                          : undefined
                      }
                      className={`${chatFontClassName} bg-[var(--shiny)] border border-[var(--secondary-hover)] text-[var(--black)] text-start rounded-[32px] shadow-sm px-[20px] py-[14px] text-[16px] leading-[1.4] whitespace-pre-wrap break-words`}
                    >
                      {message.content}
                    </div>
                    {userOverflowing && !userExpanded && (
                      <div className="absolute bottom-0 left-0 right-0 flex flex-col rounded-b-[30px] overflow-hidden pointer-events-none">
                        <div className="h-[60px] w-full bg-gradient-to-t from-[var(--shiny)] to-transparent" />
                        <div className="h-auto w-full flex items-center justify-center bg-[var(--shiny)] backdrop-blur-[100px] py-[6px] pointer-events-auto">
                          <button
                            onClick={() => setUserExpanded(true)}
                            className="outline-none text-[13px] font-[600] text-[var(--black)] bg-[var(--secondary-hover)] hover:bg-[var(--secondary-focus)] transition-colors duration-150 rounded-[10px] px-[12px] py-[5px] cursor-pointer"
                          >
                            {t("agent.showMore", "Show More")}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                {!isQueued && (
                  <div
                    className={`agent-msg-actions relative flex items-center w-full min-h-[26px] px-[20px]`}
                  >
                    <div className="flex items-center gap-[10px]">
                      {userOverflowing && userExpanded && (
                        <button
                          onClick={() => setUserExpanded(false)}
                          className="outline-none text-[13px] font-[600] text-[var(--black)] bg-[var(--secondary-hover)] hover:bg-[var(--secondary-focus)] transition-colors duration-150 rounded-[10px] px-[12px] py-[5px] cursor-pointer"
                        >
                          {t("agent.showLess", "Show Less")}
                        </button>
                      )}
                    </div>
                    <div
                      className={`absolute inset-y-0 flex items-center gap-[4px] ${isRTLMsg ? "left-0" : "right-0"}`}
                    >
                      <MshTooltip label={formatFullDate(message.timestamp)} disabled={isTouch}>
                        <span className="opacity-0 group-hover/user:opacity-100 agent-msg-actions-child transition-opacity duration-200 text-[12px] text-[var(--gray)] whitespace-nowrap cursor-default pt-[1px] mr-[8px]">
                          {formattedTime}
                        </span>
                      </MshTooltip>

                      {!readOnly && nextAssistantMessageId && (
                        <MshTooltip label={t("agent.actRegenerate", "Retry")} disabled={isTouch}>
                          <button
                            onClick={() => {
                              onRegenerate?.(nextAssistantMessageId, {
                                modelId: selectedModel,
                                webSearch: webSearchEnabled,
                              });
                            }}
                            disabled={busy}
                            aria-label={t("agent.actRegenerate", "Retry")}
                            className={
                              busy
                                ? "opacity-40 agent-msg-actions-child w-[26px] h-[26px] items-center justify-center flex rounded-[7px] text-[var(--gray)] cursor-not-allowed"
                                : "opacity-0 group-hover/user:opacity-100 agent-msg-actions-child w-[26px] h-[26px] items-center justify-center flex rounded-[7px] text-[var(--gray)] transition-all duration-200 ease hover:text-[var(--black)] hover:bg-[var(--secondary-focus)]"
                            }
                          >
                            <ResetIcon width={17} height={17} />
                          </button>
                        </MshTooltip>
                      )}
                      {!readOnly && (
                        <MshTooltip label={t("agent.actEdit", "Edit")} disabled={isTouch}>
                          <button
                            onClick={() => setIsEditing(true)}
                            disabled={busy}
                            aria-label={t("agent.actEdit", "Edit")}
                            className={
                              busy
                                ? "opacity-40 agent-msg-actions-child w-[26px] h-[26px] items-center justify-center flex rounded-[7px] text-[var(--gray)] cursor-not-allowed"
                                : "opacity-0 group-hover/user:opacity-100 agent-msg-actions-child w-[26px] h-[26px] items-center justify-center flex rounded-[7px] text-[var(--gray)] transition-all duration-200 ease hover:text-[var(--black)] hover:bg-[var(--secondary-focus)]"
                            }
                          >
                            <EditIcon width={16} height={16} />
                          </button>
                        </MshTooltip>
                      )}
                      <MshTooltip label={t("agent.actCopy")} disabled={isTouch}>
                        <button
                          onClick={copyCombined}
                          aria-label={t("agent.actCopy")}
                          className="opacity-0 group-hover/user:opacity-100 agent-msg-actions-child w-[26px] h-[26px] items-center justify-center flex rounded-[7px] text-[var(--gray)] transition-all duration-200 ease hover:text-[var(--black)] hover:bg-[var(--secondary-focus)]"
                        >
                          <IconSwitch
                            active={userCopied}
                            onIcon={<Check size={18} />}
                            offIcon={<CopyIcon width={14} height={14} />}
                          />
                        </button>
                      </MshTooltip>
                      {hasBranches && message.promptBranches && (
                        <div className="flex items-center gap-[2px]">
                          <ActionBtn
                            icon={<BottomIcon width={22} height={22} className="rotate-[90deg]" />}
                            disabled={busy || activeBranchIndex === 0}
                            onClick={() =>
                              onNavigatePromptBranch?.(message.id, activeBranchIndex - 1)
                            }
                            tooltip={
                              isTouch ? undefined : t("agent.actPrevResponse", "Previous response")
                            }
                          />
                          <span className="text-[14px] text-[var(--black)] tabular-nums select-none px-[2px] min-w-[30px] text-center">
                            {activeBranchIndex + 1}/{message.promptBranches.length}
                          </span>
                          <ActionBtn
                            icon={<BottomIcon width={22} height={22} className="-rotate-[90deg]" />}
                            disabled={
                              busy || activeBranchIndex === message.promptBranches.length - 1
                            }
                            onClick={() =>
                              onNavigatePromptBranch?.(message.id, activeBranchIndex + 1)
                            }
                            tooltip={
                              isTouch ? undefined : t("agent.actNextResponse", "Next response")
                            }
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div
              aria-hidden={!isQueued}
              className="overflow-hidden shrink-0 transition-[width,margin] duration-200 ease-out"
              style={{
                width: isQueued ? "40px" : "0px",
                marginInlineStart: isQueued ? "10px" : "0px",
              }}
            >
              <MshTooltip label={t("agent.removeQueued", "Remove from queue")} disabled={isTouch}>
                <button
                  type="button"
                  onClick={() => onRemoveQueued?.(message.id)}
                  tabIndex={isQueued ? 0 : -1}
                  aria-label={t("agent.removeQueued", "Remove from queue")}
                  className="w-[34px] h-[34px] rounded-[14px] flex items-center justify-center text-[var(--gray)] bg-[var(--hover)] border border-[var(--focus)] hover:bg-[var(--secondary-hover)] transition-[opacity,transform,background-color,color] duration-200 ease-out cursor-pointer outline-none"
                  style={{
                    opacity: isQueued ? 1 : 0,
                    transform: isQueued ? "scale(1)" : "scale(0.96)",
                  }}
                >
                  <CloseIcon width={16} height={16} />
                </button>
              </MshTooltip>
            </div>
          </div>
        </div>
        {pastedModal}
      </>
    );
  }

  // ── Assistant message ────────────────────────────────────────────────────────
  const hasContent = !!message.content || Boolean(message.parts?.length);
  const alwaysVisible = isLast && hasContent && !streaming;
  const abp = chatBidiProps(message.content);
  const activeVariantIndex = message.activeVariantIndex ?? 0;

  return (
    <>
      <div className="w-full group/msg flex flex-col">
        <div
          className={`max-w-[100%] min-w-0 transition-opacity duration-200 ${
            isRegenerating && regeneratingPhase === "fading" ? "opacity-0" : "opacity-100"
          }`}
        >
          {message.parts?.length ? (
            <AgentResponseBody
              parts={message.parts}
              streaming={streaming}
              readOnly={readOnly}
              answeredWith={answeredWith}
              className={chatFontClassName}
              style={chatColorVars}
              onSuggestionClick={onSuggestionClick}
            />
          ) : hasContent ? (
            <div className={chatFontClassName} style={chatColorVars}>
              <Markdown
                content={message.content}
                dir={abp.dir}
                streaming={streaming}
                onSuggestionClick={onSuggestionClick}
              />
            </div>
          ) : streaming && searching ? (
            <ShimmerStatus
              icon={<SearchIcon className="w-[15px] h-[15px]" color="var(--gray)" />}
              phrase={t("agent.searchingWeb", "Searching the web...")}
            />
          ) : streaming ? (
            <ShimmerStatus icon={<SparkIcon className="w-[20px] h-[20px]" color="var(--gray)" />} />
          ) : null}
        </div>

        {message.citations && message.citations.length > 0 && (
          <div className="mt-[10px] flex flex-wrap items-center gap-[6px]">
            <span className="text-[12px] font-[600] text-[var(--gray)]">
              {t("agent.sources", "Sources")}
            </span>
            {message.citations.map((citation, index) => {
              const url = safeCitationUrl(citation.url);
              if (!url) return null;
              let host = url;
              try {
                host = new URL(url).hostname.replace(/^www\./, "");
              } catch {
                return null;
              }
              const label = (citation.title ?? host)
                .replace(/[\r\n]+/g, " ")
                .replace(/([\\[\]])/g, "\\$1");
              return (
                <Markdown
                  key={`${url}-${index}`}
                  content={`[${label}](<${url}>)`}
                  className="max-w-[220px] truncate rounded-full border border-[var(--focus)] bg-[var(--hover)] px-[9px] py-[4px] transition-colors hover:bg-[var(--secondary-hover)] [&_p]:!m-0 [&_p]:!text-[12px] [&_a]:!no-underline [&_a]:!text-[var(--primary)]"
                />
              );
            })}
          </div>
        )}

        {message.interrupted && (
          <p className="text-[13px] font-[500] text-[var(--gray)] italic mt-[6px]">
            {t("agent.interrupted", "{{assistant}} was interrupted!")}
          </p>
        )}

        {hasContent && (
          <div
            className={[
              "agent-msg-actions flex items-center gap-[4px] transition-opacity duration-200",
              resolvedSkillData ? "mt-[16px]" : "mt-[8px]",
              alwaysVisible || moreMenuOpen
                ? "opacity-100"
                : "opacity-0 group-hover/msg:opacity-100",
            ].join(" ")}
          >
            <ActionBtn
              icon={
                <IconSwitch
                  active={aiCopied}
                  onIcon={<Check size={22} />}
                  offIcon={<CopyIcon width={18} height={18} />}
                />
              }
              onClick={() => copyText(message.content, setAiCopied)}
              tooltip={isTouch ? undefined : t("agent.actCopy")}
            />

            <ActionBtn
              icon={<LikeIcon width={19} height={19} />}
              active={liked}
              locked={feedbackLocked}
              onClick={handleLike}
              tooltip={isTouch ? undefined : t("agent.actLike")}
            />

            <ActionBtn
              icon={<BadIcon width={19} height={19} />}
              active={disliked}
              locked={feedbackLocked}
              onClick={openDislikeModal}
              tooltip={isTouch ? undefined : t("agent.actDislike")}
            />

            {!readOnly && (
              <ActionBtn
                icon={<ResetIcon width={18} height={18} />}
                disabled={busy}
                onClick={() => {
                  onRegenerate?.(message.id, {
                    modelId: selectedModel,
                    webSearch: webSearchEnabled,
                  });
                }}
                tooltip={isTouch ? undefined : t("agent.actRegenerate")}
              />
            )}

            {!readOnly && (
              <ActionBtn
                icon={<ArchiveIcon width={17} height={17} />}
                active={isArchived}
                onClick={() => {
                  void toggleArchive({
                    message,
                    userPromptContent: userPrompt ?? "",
                    userPromptTimestamp: userPromptTimestamp ?? message.timestamp,
                    conversationId,
                    conversationName,
                  });
                }}
                tooltip={
                  isTouch ? undefined : isArchived ? t("agent.unarchive") : t("agent.actArchive")
                }
              />
            )}

            <MshDropdown
              title={t("agent.actMoreOptions")}
              align="start"
              onOpenChange={setMoreMenuOpen}
              trigger={
                <MshTooltip
                  label={t("agent.actMoreOptions")}
                  disabled={isTouch}
                  forceHide={moreMenuOpen}
                >
                  <button
                    aria-label={t("agent.actMoreOptions")}
                    className={`p-[5px] rounded-[7px] text-[var(--gray)] transition-colors duration-150 flex items-center justify-center cursor-pointer ${
                      moreMenuOpen ? "bg-[var(--secondary-focus)]" : "hover:bg-[var(--border)]"
                    }`}
                  >
                    <MoreIcon width={16} height={16} />
                  </button>
                </MshTooltip>
              }
              items={[
                {
                  key: "details",
                  label: t("agent.actSeeDetails"),
                  icon: <InfoIcon width={25} height={25} />,
                  onClick: () => setDetailsModalOpen(true),
                },
                {
                  key: "search",
                  label: t("agent.actSearchGoogle"),
                  icon: <SearchIcon width={22} height={22} />,
                  onClick: () => handleSearchGoogle(),
                },
                {
                  key: "download",
                  label: t("agent.actDownloadTxt"),
                  icon: <DdownloadIcon width={25} height={25} />,
                  onClick: () => handleDownloadTxt(),
                },
              ]}
            />

            {message.variants && message.variants.length > 1 && (
              <div className="flex items-center gap-[2px]">
                <div className="h-[12px] border-r border-[var(--secondary-focus)] mx-[6px]"></div>
                <ActionBtn
                  icon={<BottomIcon width={22} height={22} className="rotate-[90deg]" />}
                  disabled={isRegenerating || activeVariantIndex === 0}
                  onClick={() => onNavigateVariant?.(message.id, activeVariantIndex - 1)}
                  tooltip={isTouch ? undefined : t("agent.actPrevResponse", "Previous response")}
                />
                <span className="text-[14px] text-[var(--black)] tabular-nums select-none px-[2px] min-w-[30px] text-center">
                  {activeVariantIndex + 1}/{message.variants.length}
                </span>
                <ActionBtn
                  icon={<BottomIcon width={22} height={22} className="-rotate-[90deg]" />}
                  disabled={isRegenerating || activeVariantIndex === message.variants.length - 1}
                  onClick={() => onNavigateVariant?.(message.id, activeVariantIndex + 1)}
                  tooltip={isTouch ? undefined : t("agent.actNextResponse", "Next response")}
                />
              </div>
            )}

            <MshTooltip
              label={formatFullDate(message.timestamp)}
              disabled={isTouch}
              className="ms-auto"
            >
              <span className="text-[12px] text-[var(--gray)] pe-[2px] whitespace-nowrap cursor-default">
                {formattedTime}
              </span>
            </MshTooltip>
          </div>
        )}
      </div>

      <ResponseDetailsModal
        isOpen={detailsModalOpen}
        onClose={() => setDetailsModalOpen(false)}
        meta={message.responseMeta}
      />
      <DislikeFeedbackModal
        isOpen={modalOpen}
        onSubmit={handleModalSubmit}
        onSkip={handleModalSkip}
        onClose={() => setModalOpen(false)}
      />
    </>
  );
}

export default memo(ChatMessage);
