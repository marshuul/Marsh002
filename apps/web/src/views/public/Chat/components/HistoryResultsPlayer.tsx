import { useNavigate } from "react-router-dom";
import { detectDir } from "../../../../lib/bidi";
import { useTranslation } from "../../../../lib/i18n";
import { useOptionalAgentData } from "../AgentDataContext";

interface Match {
  conversationId: string;
  title: string;
  excerpt: string;
}
function matchesOf(data: unknown): Match[] {
  if (!data || typeof data !== "object" || !("matches" in data) || !Array.isArray(data.matches))
    return [];
  return data.matches
    .filter((match: unknown): match is Match =>
      Boolean(
        match &&
          typeof match === "object" &&
          "conversationId" in match &&
          typeof match.conversationId === "string" &&
          "title" in match &&
          typeof match.title === "string" &&
          "excerpt" in match &&
          typeof match.excerpt === "string",
      ),
    )
    .slice(0, 5);
}
export default function HistoryResultsPlayer({ data }: { data: unknown }) {
  const { t } = useTranslation();
  const agentData = useOptionalAgentData();
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-[6px] rounded-[20px] border border-[var(--secondary-hover)] bg-[var(--solid)] p-[10px]">
      {matchesOf(data).map((match) => (
        <button
          key={match.conversationId}
          type="button"
          disabled={!agentData}
          onClick={() => {
            agentData?.selectConversation(match.conversationId);
            navigate("/");
          }}
          dir={detectDir(match.title)}
          className="outline-none rtl:font-tajawal rounded-[12px] p-[12px] text-start rtl:text-right hover:bg-[var(--secondary-hover)] transition-colors"
        >
          <span className="block text-[16px] text-[var(--primary)]">{match.title}</span>
          <span className="block text-[13px] text-[var(--gray)] line-clamp-2">{match.excerpt}</span>
        </button>
      ))}
      {matchesOf(data).length === 0 && (
        <p className="p-[10px] text-[14px] text-[var(--gray)]">{t("agent.historyNoResults")}</p>
      )}
    </div>
  );
}
