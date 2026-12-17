import { useEffect, useState } from "react";
import { AgentLogo } from "../../../../components/logo/AgentLogo";
import MarshMatrix from "../../../../components/ui/MarshMatrix";
import { useAuth } from "../../../../contexts/AuthContext";
import { NEW_CHAT_DRAFT_KEY } from "../../../../lib/agentLocal";
import { useTranslation } from "../../../../lib/i18n";
import { useAgentData } from "../AgentDataContext";
import type { SendOptions } from "../useAgent";
import AgentBlur from "./AgentBlur";
import ChatInput from "./ChatInput";
import SuggestionChips from "./SuggestionChips";

interface EmptyStateProps {
  onSend: (text: string, options?: SendOptions) => void;
}

const USERNAME_RESOLUTION_TIMEOUT_MS = 1800;

export default function EmptyState({ onSend }: EmptyStateProps) {
  const { t } = useTranslation();
  const { streaming, abort, isTemporary } = useAgentData();
  const { userProfile, loading: authLoading, settings } = useAuth();
  const { startBackground, startGlow, startSuggestions } = settings.appearance;
  const [usernameVisible, setUsernameVisible] = useState(false);
  const resolvedUsername = userProfile?.displayName?.trim().split(/\s+/)[0] ?? "";
  // No name is asked for up front, so the greeting only includes one once it is set.
  const shouldShowUsername = !isTemporary && resolvedUsername !== "";
  const usernameResolved = !authLoading && userProfile !== null;

  useEffect(() => {
    setUsernameVisible(false);
    if (!shouldShowUsername) return;

    let revealFrame = 0;
    const timeout = window.setTimeout(
      () => {
        revealFrame = requestAnimationFrame(() => setUsernameVisible(true));
      },
      usernameResolved ? 0 : USERNAME_RESOLUTION_TIMEOUT_MS,
    );

    return () => {
      window.clearTimeout(timeout);
      cancelAnimationFrame(revealFrame);
    };
  }, [shouldShowUsername, userProfile, usernameResolved]);

  const prompt = isTemporary ? t("agent.temporaryVisitor") : t("agent.whatWorkingOnBase");

  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 830px)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 830px)");
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  return (
    <div className="flex-1 relative flex flex-col items-center justify-center px-[16px] @max-[830px]/agent:px-0 overflow-hidden">
      {startBackground && <MarshMatrix opacity={0.8} />}
      <div className="relative z-[1] w-full max-w-[680px] flex flex-col items-center gap-[30px] transform-gpu @max-[830px]/agent:absolute @max-[830px]/agent:inset-0 @max-[830px]/agent:justify-center @max-[830px]/agent:gap-[16px] @max-[830px]/agent:px-[20px] @max-[830px]/agent:mx-auto">
        <div className="chat-intro text-center flex flex-col items-center @max-[830px]/agent:pb-[214px]">
          <AgentLogo className="w-[44px] h-[44px] mb-[34px]" />
          <p className="text-[20px] text-[var(--primary)] capitalize -mt-[22px] px-[14px] [@media(max-width:430px)]:text-[18px]">
            {prompt}
            {!isTemporary && !shouldShowUsername && "?"}
            {shouldShowUsername && (
              <span
                aria-hidden={!usernameVisible}
                className={`inline-grid transition-[grid-template-columns] duration-300 ease-out ${
                  usernameVisible ? "grid-cols-[1fr]" : "grid-cols-[0fr]"
                }`}
              >
                <span className="overflow-hidden whitespace-nowrap">
                  {t("agent.greetingNameSuffix", { name: resolvedUsername })}
                </span>
              </span>
            )}
          </p>
        </div>

        <div className="relative w-full @max-[830px]/agent:fixed @max-[830px]/agent:inset-x-0 @max-[830px]/agent:bottom-0 @max-[830px]/agent:w-auto @max-[830px]/agent:px-[20px] @max-[830px]/agent:pb-[10px] @max-[830px]/agent:pt-[6px] @max-[830px]/agent:z-[40]">
          {startGlow && <AgentBlur active={false} sinkBottom grayscale={isTemporary} fadeIn />}
          <ChatInput
            onSend={onSend}
            autoFocus
            streaming={streaming}
            onAbort={abort}
            atBottom={isMobile}
            draftKey={NEW_CHAT_DRAFT_KEY}
            isTemporary={isTemporary}
            emptyState
          />
        </div>

        {startSuggestions && (
          <div className="chat-intro relative z-[8] w-full @max-[830px]/agent:hidden">
            <SuggestionChips onSelect={onSend} />
          </div>
        )}
      </div>
    </div>
  );
}
