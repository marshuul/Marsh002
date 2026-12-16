import { SearchIcon } from "lucide-react";
import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { candyBarState } from "../../../components/ui/candyBar/candyBarState";
import FilterPills from "../../../components/ui/FilterPills";
import Markdown from "../../../components/ui/Markdown";
import { useArchive } from "../../../contexts/ArchiveContext";
import { useAuth } from "../../../contexts/AuthContext";
import { chatBidiProps } from "../../../lib/bidi";
import {
  CHAT_MIXED_FONT_CLASS,
  resolveChatArabicFontClassName,
  resolveChatFontClassName,
  resolveChatFontSizeClassName,
  resolveChatLinkColorValue,
  resolveChatSuggestionColorValue,
} from "../../../lib/chatFont";
import type { DateGroupKey } from "../../../lib/dateGrouping";
import { DATE_GROUP_ORDER, getDateGroup, matchesDateFilter } from "../../../lib/dateGrouping";
import { useTranslation } from "../../../lib/i18n";
import { fuzzySearch } from "../../../lib/utils";
import type { ArchivedResponse } from "../../../types/archive";
import { useAgentData } from "./AgentDataContext";
import AgentResponseBody from "./components/AgentResponseBody";
import ArchiveResponsePreview from "./components/ArchiveResponsePreview";

type TimeFilter = "all" | DateGroupKey;

function formatTs(ts: number, lang: string): string {
  const language = lang.split("-")[0];
  return new Date(ts).toLocaleString(
    language === "ar" ? "ar-MA" : language === "fr" ? "fr-MA" : "en-US",
    {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: language === "en",
    },
  );
}

interface QAItemProps {
  item: ArchivedResponse;
  onUnarchive: (item: ArchivedResponse) => void;
  onOpen: (item: ArchivedResponse) => void;
  lang: string;
  title: string;
}

function QAItem({ item, onUnarchive, onOpen, lang, title }: QAItemProps) {
  const { t } = useTranslation();
  const { userProfile } = useAuth();
  const titleBp = chatBidiProps(title);
  const chatFontClassName = `${resolveChatFontClassName(userProfile?.agentChatFont)} ${resolveChatFontSizeClassName(userProfile?.agentChatFontSize)} ${resolveChatArabicFontClassName(userProfile?.agentChatArabicFont)} ${CHAT_MIXED_FONT_CLASS}`;
  const chatColorVars = {
    "--link-color": resolveChatLinkColorValue(userProfile?.agentChatLinkColor),
    "--suggestion-color": resolveChatSuggestionColorValue(userProfile?.agentChatSuggestionColor),
  } as CSSProperties;
  const promptBp = chatBidiProps(item.user_prompt_content);
  const responseBp = chatBidiProps(item.ai_response_content);
  const hasToolUI = Boolean(
    item.ai_response_parts?.some((part) => part.type === "tool" && part.artifact),
  );
  const responseBody = item.ai_response_parts?.length ? (
    <AgentResponseBody
      parts={item.ai_response_parts}
      readOnly
      className={chatFontClassName}
      style={chatColorVars}
    />
  ) : (
    <div className={chatFontClassName} style={chatColorVars}>
      <Markdown content={item.ai_response_content} dir={responseBp.dir} />
    </div>
  );

  return (
    <div className="flex flex-col gap-[6px]">
      <div
        dir={titleBp.dir}
        className={`flex items-baseline gap-[8px] min-w-0 px-[4px] pt-[8px] ${titleBp.dir === "rtl" ? "text-right" : "text-left"}`}
      >
        <p
          className={`min-w-0 truncate text-[20px] font-[400] text-[var(--color)] ${titleBp.className}`}
        >
          {title}
        </p>
        <span
          aria-hidden="true"
          className="self-center h-[4px] w-[4px] shrink-0 rounded-full bg-[var(--gray)]"
        />
        <time
          dateTime={new Date(item.archived_at_timestamp).toISOString()}
          className="shrink-0 text-[12px] font-[500] text-[var(--gray)]"
        >
          {formatTs(item.archived_at_timestamp, lang)}
        </time>
      </div>
      <div className="flex flex-col gap-[20px] px-[20px] py-[20px] rounded-[30px] bg-[var(--hover)] border border-[var(--border)] shadow-md group">
        <div
          dir="ltr"
          className={`flex w-full ${promptBp.dir === "rtl" ? "justify-start" : "justify-end"}`}
        >
          <div dir={promptBp.dir} className="min-w-0 max-w-[80%]">
            <div
              className={`${chatFontClassName} bg-[var(--shiny)] border border-[var(--secondary-hover)] text-[var(--black)] text-start rounded-[32px] shadow-sm px-[20px] py-[14px] text-[16px] leading-[1.4] whitespace-pre-wrap break-words w-full`}
            >
              {item.user_prompt_content}
            </div>
          </div>
        </div>

        <div
          dir={responseBp.dir}
          className={`min-w-0 ${responseBp.dir === "rtl" ? "text-right" : "text-left"}`}
        >
          {hasToolUI ? (
            responseBody
          ) : (
            <ArchiveResponsePreview key={item.message_id}>{responseBody}</ArchiveResponsePreview>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-[6px] mt-[10px]">
          <button
            type="button"
            onClick={() => onUnarchive(item)}
            className="outline-none h-[33px] px-[10px] flex items-center gap-[6px] rounded-[12px] text-[16px] font-[500] text-[var(--black)] hover:bg-[var(--secondary-hover)] hover:text-[var(--black)] transition-all duration-200 ease opacity-0 group-hover:opacity-100"
          >
            {t("agent.unarchive")}
          </button>
          <button
            type="button"
            onClick={() => onOpen(item)}
            className="outline-none h-[33px] px-[10px] flex items-center bg-[var(--color)] gap-[6px] rounded-[12px] text-[16px] font-[500] text-[var(--white)] hover:bg-[var(--color-shade)] transition-colors"
          >
            {t("agent.showInConversation")}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AgentArchives() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { archives, archivesLoading, loadArchives, toggleArchive } = useArchive();
  const { conversationExists } = useAgentData();

  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<TimeFilter>("all");

  useEffect(() => {
    void loadArchives();
  }, [loadArchives]);

  const TIME_FILTERS: { key: TimeFilter; label: string }[] = [
    { key: "all", label: t("agent.archiveFilterAll") },
    { key: "today", label: t("agent.today") },
    { key: "yesterday", label: t("agent.yesterday") },
    { key: "thisWeek", label: t("agent.thisWeek") },
    { key: "thisMonth", label: t("agent.thisMonth") },
    { key: "thisYear", label: t("agent.thisYear") },
  ];

  const filtered = useMemo(() => {
    const q = query.trim();
    return archives.filter((item) => {
      const matchesFilter =
        activeFilter === "all" || matchesDateFilter(item.archived_at_timestamp, activeFilter);
      const matchesQuery =
        !q || fuzzySearch(q, item.user_prompt_content) || fuzzySearch(q, item.ai_response_content);
      return matchesFilter && matchesQuery;
    });
  }, [archives, activeFilter, query]);

  const grouped = useMemo(() => {
    const byDate = new Map<DateGroupKey, Map<string, ArchivedResponse[]>>();

    for (const item of filtered) {
      const dateKey = getDateGroup(item.archived_at_timestamp);
      if (!byDate.has(dateKey)) byDate.set(dateKey, new Map());
      const byConv = byDate.get(dateKey)!;
      const arr = byConv.get(item.conversation_id) ?? [];
      arr.push(item);
      byConv.set(item.conversation_id, arr);
    }

    return DATE_GROUP_ORDER.filter((k) => byDate.has(k)).map((dateKey) => ({
      dateKey,
      conversations: [...byDate.get(dateKey)!.entries()].map(([convId, items]) => ({
        convId,
        convName: items[0]?.conversation_name || t("agent.newChat", "New Chat"),
        items,
      })),
    }));
  }, [filtered, t]);

  async function handleUnarchive(item: ArchivedResponse) {
    await toggleArchive({
      message: {
        id: item.message_id,
        role: "assistant",
        content: item.ai_response_content,
        parts: item.ai_response_parts,
        timestamp: item.ai_response_timestamp,
      },
      userPromptContent: item.user_prompt_content,
      userPromptTimestamp: item.user_prompt_timestamp,
      conversationId: item.conversation_id,
      conversationName: item.conversation_name,
    });
  }

  async function handleOpen(item: ArchivedResponse) {
    const exists = await conversationExists(item.conversation_id);
    if (!exists) {
      candyBarState.show({
        message: t("agent.archiveChatDeleted"),
        closeLabel: t("common.close"),
        duration: 3000,
      });
      return;
    }
    navigate("/");
  }

  const lang = i18n.language;

  return (
    <div className="page flex-1 flex flex-col min-h-0 overflow-hidden">
      <div className="shrink-0 px-[20px] pt-[20px] mt-[70px]">
        <div className="flex items-center justify-between gap-[20px] max-w-[900px] mx-auto [@media(max-width:666px)]:flex-col [@media(max-width:666px)]:items-stretch [@media(max-width:666px)]:gap-[12px]">
          <h1 className="text-[32px] leading-none font-[600] text-[var(--black)] shrink-0">
            {t("agent.archives")}
          </h1>
          <div className="flex items-center gap-[14px] bg-[var(--solid)] border border-[var(--border)] rounded-full px-[16px] h-[50px] w-full max-w-[320px] [@media(max-width:666px)]:max-w-none">
            <SearchIcon width={22} height={22} className="shrink-0" color="var(--gray)" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("agent.archiveSearch")}
              className="flex-1 min-w-0 h-full bg-transparent text-[18px] text-[var(--black)] placeholder:text-[var(--gray)] focus:placeholder:opacity-0 outline-none focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="shrink-0 px-[20px] py-[12px]">
        <div className="max-w-[900px] mx-auto">
          <FilterPills
            options={TIME_FILTERS}
            isActive={(key) => activeFilter === key}
            onSelect={setActiveFilter}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-[20px] pb-[24px]">
        <div className="max-w-[900px] mx-auto">
          {archivesLoading && archives.length === 0 ? (
            <p className="text-[18px] text-[var(--gray)] text-center py-[40px]">
              {t("notify.loading", "Loading…")}
            </p>
          ) : grouped.length === 0 ? (
            <p className="text-[18px] text-[var(--gray)] text-center py-[40px]">
              {t("agent.archivesEmpty")}
            </p>
          ) : (
            grouped.map(({ dateKey, conversations }) => (
              <div key={dateKey} className="mb-[20px]">
                <p className="text-[16px] text-[var(--gray)] font-[500] px-[4px] pb-[6px] pt-[8px]">
                  {t(`agent.${dateKey}`)}
                </p>

                {conversations.map(({ convId, convName, items }) => (
                  <div key={convId} className="mb-[12px]">
                    <div className="flex flex-col gap-[6px]">
                      {items.map((item) => (
                        <QAItem
                          key={item.archive_event_id}
                          item={item}
                          onUnarchive={handleUnarchive}
                          onOpen={handleOpen}
                          lang={lang}
                          title={convName}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
