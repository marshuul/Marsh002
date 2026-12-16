import type { Message as MessageType } from "@marsh002/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api, sendMessage } from "../lib/api";
import { Composer } from "./Composer";
import { Message } from "./Message";

interface Props {
  conversationId: string;
  assistantName: string;
}

export function ChatView({ conversationId, assistantName }: Props) {
  const queryClient = useQueryClient();
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [pendingUser, setPendingUser] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const thread = useQuery({
    queryKey: ["conversation", conversationId],
    queryFn: async () => {
      const res = await api.conversations[":id"].$get({ param: { id: conversationId } });
      if (!res.ok) throw new Error("Failed to load conversation");
      return res.json();
    },
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll whenever content changes
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [thread.data, draft, pendingUser]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const send = async (content: string) => {
    setError(null);
    setBusy(true);
    setPendingUser(content);
    setDraft("");
    const abort = new AbortController();
    abortRef.current = abort;
    try {
      for await (const event of sendMessage(conversationId, { content }, abort.signal)) {
        if (event.type === "text") setDraft((d) => d + event.delta);
        else if (event.type === "error") setError(event.message);
      }
    } catch {
      if (!abort.signal.aborted) setError("The connection was interrupted.");
    } finally {
      setBusy(false);
      setPendingUser(null);
      setDraft("");
      abortRef.current = null;
      await queryClient.invalidateQueries({ queryKey: ["conversation", conversationId] });
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      await queryClient.invalidateQueries({ queryKey: ["usage"] });
    }
  };

  const messages: MessageType[] = thread.data?.messages ?? [];

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
          {messages.length === 0 && !pendingUser && (
            <p className="py-24 text-center text-zinc-500">Say something to {assistantName}.</p>
          )}
          {messages.map((m) => (
            <Message
              key={m.id}
              author={m.role}
              content={m.content}
              assistantName={assistantName}
              tokens={{ input: m.inputTokens, output: m.outputTokens }}
            />
          ))}
          {pendingUser && (
            <Message author="user" content={pendingUser} assistantName={assistantName} />
          )}
          {draft && <Message author="assistant" content={draft} assistantName={assistantName} />}
          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-500"
            >
              {error}
            </p>
          )}
          <div ref={bottomRef} />
        </div>
      </div>
      <Composer busy={busy} onSend={send} onStop={() => abortRef.current?.abort()} />
    </div>
  );
}
