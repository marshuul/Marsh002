import { format } from "date-fns";
import { memo, useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DeleteIcon, OpenIcon } from "../../../../assets/icons";
import { MshModal } from "../../../../components/ui/MshModal";
import MshTooltip from "../../../../components/ui/MshTooltip";
import { useAuth } from "../../../../contexts/AuthContext";
import { AGENT_UPDATED_EVENT, getIndex } from "../../../../lib/agentLocal";
import { getSidebarDateGroup, sidebarDateGroupLabel } from "../../../../lib/dateGrouping";
import { useTranslation } from "../../../../lib/i18n";
import { deleteMemory, type StoredMemory, subscribeMemories } from "../../../../services/memories";
import { useAgentData } from "../../../public/Chat/AgentDataContext";
import { SettingField } from "../../SettingField";

function MemoryDot() {
  return <span className="w-[3px] h-[3px] rounded-full bg-[var(--gray)] shrink-0" />;
}

interface MemoryCardProps {
  memory: StoredMemory;
  conversationTitle: string;
  hasConversation: boolean;
  deleting: boolean;
  onGoTo: (memory: StoredMemory) => void;
  onRequestDelete: (id: string) => void;
}

const MemoryCard = memo(function MemoryCard({
  memory,
  conversationTitle,
  hasConversation,
  deleting,
  onGoTo,
  onRequestDelete,
}: MemoryCardProps) {
  const { t, i18n } = useTranslation();

  const groupLabel = sidebarDateGroupLabel(t, getSidebarDateGroup(memory.createdAt));
  const dateLocale = i18n.language === "en" ? "en-US" : "en-GB";
  const exactDate = `${new Date(memory.createdAt).toLocaleDateString(dateLocale)} ${t(
    "settings.agentMemoryAt",
    "at",
  )} ${format(memory.createdAt, "h:mm a")}`;

  return (
    <div className="flex flex-col gap-[10px] p-[16px] bg-[var(--solid)] border border-[var(--border)] rounded-[24px] min-w-0 h-full">
      <div className="flex items-center justify-between gap-[8px]">
        <p dir="auto" className="text-[12px] font-[600] text-[var(--gray)] truncate min-w-0">
          {t("settings.agentMemoryFrom", "From: {{name}}", {
            name: conversationTitle,
          })}
        </p>
        <div className="flex items-center gap-[2px] shrink-0">
          <MshTooltip label={t("tooltips.goToConversation", "Go to conversation")}>
            <button
              type="button"
              onClick={() => onGoTo(memory)}
              disabled={!hasConversation}
              aria-label={t("tooltips.goToConversation", "Go to conversation")}
              className="no-click-effect outline-none w-[28px] h-[28px] flex items-center justify-center rounded-[10px] text-[var(--gray)] hover:text-[var(--black)] hover:bg-[var(--hover)] transition-colors duration-150 ease disabled:opacity-40 disabled:pointer-events-none"
            >
              <OpenIcon width={15} height={15} />
            </button>
          </MshTooltip>
          <MshTooltip label={t("tooltips.deleteMemory", "Delete memory")}>
            <button
              type="button"
              onClick={() => onRequestDelete(memory.id)}
              disabled={deleting}
              aria-label={t("tooltips.deleteMemory", "Delete memory")}
              className="no-click-effect outline-none w-[28px] h-[28px] flex items-center justify-center rounded-[10px] text-[var(--error-text)] hover:bg-[var(--error-background)] transition-colors duration-150 ease disabled:opacity-40 disabled:pointer-events-none"
            >
              <DeleteIcon width={15} height={15} />
            </button>
          </MshTooltip>
        </div>
      </div>

      <p dir="auto" className="text-[15px] font-[500] text-[var(--black)] leading-[1.4] flex-1">
        {memory.text}
      </p>

      <div className="flex items-center gap-[6px] text-[12px] font-[500] text-[var(--gray)] mt-auto pt-[2px]">
        <span className="truncate">{groupLabel}</span>
        <MemoryDot />
        <span className="whitespace-nowrap">{exactDate}</span>
      </div>
    </div>
  );
});

function MemorySection() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { selectConversation } = useAgentData();
  const [memories, setMemories] = useState<StoredMemory[] | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [memoryToDelete, setMemoryToDelete] = useState<string | null>(null);
  const [conversationTitles, setConversationTitles] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    if (!user) {
      setMemories([]);
      return;
    }
    return subscribeMemories(
      (items) => setMemories([...items].sort((a, b) => b.createdAt - a.createdAt)),
      (err) => console.error("[MemorySection] subscribe failed:", err),
    );
  }, [user]);

  useEffect(() => {
    if (!user) {
      setConversationTitles(new Map());
      return;
    }
    const uid = user.uid;
    const loadTitles = async () => {
      const index = await getIndex(uid);
      setConversationTitles(new Map(index.map((meta) => [meta.id, meta.title])));
    };
    void loadTitles();
    window.addEventListener(AGENT_UPDATED_EVENT, loadTitles);
    return () => window.removeEventListener(AGENT_UPDATED_EVENT, loadTitles);
  }, [user]);

  const conversationTitleFor = (memory: StoredMemory): string => {
    const id = memory.sourceConversationId;
    const title = id ? conversationTitles.get(id) : undefined;
    if (!id || title === undefined) {
      return t("settings.agentMemoryUnknownConversation", "Deleted conversation");
    }
    return title || t("agent.newChat", "New Chat");
  };

  const hasConversation = (memory: StoredMemory): boolean =>
    !!memory.sourceConversationId && conversationTitles.has(memory.sourceConversationId);

  const goToConversation = useCallback(
    (conversationId: string) => {
      void selectConversation(conversationId);
      navigate("/");
    },
    [navigate, selectConversation],
  );

  const handleGoTo = useCallback(
    (memory: StoredMemory) => {
      if (memory.sourceConversationId) goToConversation(memory.sourceConversationId);
    },
    [goToConversation],
  );

  const handleRequestDelete = useCallback((id: string) => {
    setMemoryToDelete(id);
  }, []);

  const handleConfirmDelete = async () => {
    if (!memoryToDelete) return;
    const id = memoryToDelete;
    setMemoryToDelete(null);
    setDeletingId(id);
    try {
      await deleteMemory(id);
    } catch (err) {
      console.error("[MemorySection] delete failed:", err);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className={`page w-full flex flex-col pt-2`}>
      <h2 className="text-[50px] font-[500] mb-[20px] text-[var(--primary)] leading-[50px] @max-[510px]:text-[40px] @max-[510px]:leading-[40px]">
        {t("settings.agentMemory", "Memory")}
      </h2>

      <div className="w-full h-auto flex flex-col gap-y-[10px]">
        <SettingField id="agent-memory-list">
          <MshModal
            isOpen={!!memoryToDelete}
            onClose={() => setMemoryToDelete(null)}
            title={t("settings.agentMemoryDeleteTitle", "Delete this memory?")}
            footer={
              <div className="flex items-center justify-end gap-[6px] px-[20px] pb-[20px]">
                <button
                  onClick={() => setMemoryToDelete(null)}
                  className="w-auto h-[32px] px-[8px] rounded-[10px] bg-[var(--hover)] border border-[var(--focus)] text-[14px] font-[500] text-[var(--black)] hover:bg-[var(--focus)] transition-colors"
                >
                  {t("common.cancel", "Cancel")}
                </button>
                <button
                  onClick={handleConfirmDelete}
                  className="w-auto h-[32px] px-[8px] rounded-[10px] bg-[var(--error-background)] text-[var(--error-text)] text-[14px] font-[600] hover:bg-[var(--error-shade)] transition-colors shadow-sm"
                >
                  {t("common.delete", "Delete")}
                </button>
              </div>
            }
          >
            <p className="text-[14px] text-[var(--gray)] font-[500]">
              {t(
                "settings.agentMemoryDeleteDesc",
                "{{assistant}} will forget this for good, and there's no getting it back.",
              )}
            </p>
          </MshModal>

          {memories === null ? null : memories.length === 0 ? (
            <div className="w-full p-[20px] bg-[var(--solid)] border border-[var(--border)] rounded-[24px]">
              <p className="text-[14px] font-[500] text-[var(--gray)]">
                {t(
                  "settings.agentMemoryEmpty",
                  "Nothing saved yet. Ask {{assistant}} to remember something and it'll show up here.",
                )}
              </p>
            </div>
          ) : (
            <div className="w-full grid grid-cols-1 @[640px]:grid-cols-2 @[1024px]:grid-cols-3 gap-[12px]">
              {memories.map((m) => (
                <MemoryCard
                  key={m.id}
                  memory={m}
                  conversationTitle={conversationTitleFor(m)}
                  hasConversation={hasConversation(m)}
                  deleting={deletingId === m.id}
                  onGoTo={handleGoTo}
                  onRequestDelete={handleRequestDelete}
                />
              ))}
            </div>
          )}
        </SettingField>
      </div>
    </div>
  );
}

export default memo(MemorySection);
