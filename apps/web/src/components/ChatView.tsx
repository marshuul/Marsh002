import { activePath, deepestLeaf, type Message as MessageType, siblingsOf } from "@marsh002/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, regenerate, sendMessage } from "../lib/api";
import { BranchSwitcher } from "./BranchSwitcher";
import { Composer } from "./Composer";
import { EditMessageComposer } from "./EditMessageComposer";
import { Message } from "./Message";
import { WorkingStatus } from "./WorkingStatus";

interface Props {
  conversationId: string;
  assistantName: string;
  /** Sent once on mount (used when a chat is started from the empty screen). */
  initialMessage?: string | undefined;
  onInitialMessageSent?: () => void;
}

/** What is shown while a reply streams: the branch up to the new turn, then the live draft. */
interface Live {
  base: MessageType[];
  pendingUser: string | null;
}

export function ChatView({
  conversationId,
  assistantName,
  initialMessage,
  onInitialMessageSent,
}: Props) {
  const queryClient = useQueryClient();
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const initialSentRef = useRef(false);
  const [live, setLive] = useState<Live | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const thread = useQuery({
    queryKey: ["conversation", conversationId],
    queryFn: async () => {
      const res = await api.conversations[":id"].$get({ param: { id: conversationId } });
      if (!res.ok) throw new Error("Failed to load conversation");
      return res.json();
    },
  });

  const all: MessageType[] = useMemo(() => thread.data?.messages ?? [], [thread.data]);
  const leafId = thread.data?.conversation.activeLeafId ?? all.at(-1)?.id ?? null;
  const path = useMemo(() => activePath(all, leafId), [all, leafId]);
  const busy = live !== null;

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll whenever content changes
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [path.length, draft, live]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const run = async (
    base: MessageType[],
    pendingUser: string | null,
    events: (signal: AbortSignal) => ReturnType<typeof sendMessage>,
  ) => {
    setError(null);
    setEditingId(null);
    setDraft("");
    setLive({ base, pendingUser });
    const abort = new AbortController();
    abortRef.current = abort;
    try {
      for await (const event of events(abort.signal)) {
        if (event.type === "text") setDraft((d) => d + event.delta);
        else if (event.type === "error") setError(event.message);
      }
    } catch {
      if (!abort.signal.aborted) setError("The connection was interrupted.");
    } finally {
      abortRef.current = null;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["conversation", conversationId] }),
        queryClient.invalidateQueries({ queryKey: ["conversations"] }),
        queryClient.invalidateQueries({ queryKey: ["usage"] }),
      ]);
      setLive(null);
      setDraft("");
    }
  };

  const send = (content: string) =>
    run(path, content, (signal) => sendMessage(conversationId, { content }, signal));

  // biome-ignore lint/correctness/useExhaustiveDependencies: must run exactly once per mount
  useEffect(() => {
    if (!initialMessage || initialSentRef.current) return;
    initialSentRef.current = true;
    onInitialMessageSent?.();
    void send(initialMessage);
  }, []);

  const edit = (message: MessageType, content: string) =>
    run(path.slice(0, path.indexOf(message)), content, (signal) =>
      sendMessage(conversationId, { content, parentId: message.parentId }, signal),
    );

  const redo = (message: MessageType) =>
    run(path.slice(0, path.indexOf(message)), null, (signal) =>
      regenerate(conversationId, message.id, signal),
    );

  const switchTo = async (siblingId: string) => {
    await api.conversations[":id"].$patch({
      param: { id: conversationId },
      json: { activeLeafId: deepestLeaf(all, siblingId) },
    });
    await queryClient.invalidateQueries({ queryKey: ["conversation", conversationId] });
  };

  const visible = live ? live.base : path;

  const renderMessage = (m: MessageType) => {
    if (editingId === m.id) {
      return (
        <EditMessageComposer
          key={m.id}
          initialValue={m.content}
          onCancel={() => setEditingId(null)}
          onSave={(text) => edit(m, text)}
        />
      );
    }
    const siblings = siblingsOf(all, m);
    const index = siblings.findIndex((s) => s.id === m.id);
    const previous = siblings[index - 1];
    const next = siblings[index + 1];
    return (
      <Message
        key={m.id}
        author={m.role}
        content={m.content}
        tokens={{ input: m.inputTokens, output: m.outputTokens }}
        persistActions={!busy && m.id === path.at(-1)?.id}
        switcher={
          siblings.length > 1 ? (
            <BranchSwitcher
              index={index}
              total={siblings.length}
              disabled={busy}
              onPrevious={() => previous && switchTo(previous.id)}
              onNext={() => next && switchTo(next.id)}
            />
          ) : undefined
        }
        {...(m.role === "user" && !busy ? { onEdit: () => setEditingId(m.id) } : {})}
        {...(m.role === "assistant" && !busy ? { onRegenerate: () => redo(m) } : {})}
      />
    );
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[820px] flex-col gap-[18px] px-10 pt-12 pb-8 max-[540px]:px-5">
          {visible.map(renderMessage)}
          {live?.pendingUser && <Message author="user" content={live.pendingUser} />}
          {draft && <Message author="assistant" content={draft} />}
          {busy && !draft && !error && <WorkingStatus name={assistantName} />}
          {error && (
            <p
              role="alert"
              className="rounded-[14px] border border-[var(--error-border)] bg-[var(--error-background)] px-4 py-2.5 text-[14px] font-medium text-[var(--error-text)]"
            >
              {error}
            </p>
          )}
          <div ref={bottomRef} />
        </div>
      </div>
      <div className="mx-auto w-full max-w-[760px] px-4 pb-4">
        <Composer
          busy={busy}
          onSend={send}
          onStop={() => abortRef.current?.abort()}
          placeholder={`Message ${assistantName}`}
        />
      </div>
    </div>
  );
}
