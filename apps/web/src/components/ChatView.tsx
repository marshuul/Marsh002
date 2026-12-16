import { activePath, deepestLeaf, type Message as MessageType, siblingsOf } from "@marsh002/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, regenerate, sendMessage } from "../lib/api";
import { BranchSwitcher } from "./BranchSwitcher";
import { Composer } from "./Composer";
import { EditMessageComposer } from "./EditMessageComposer";
import { Message } from "./Message";

interface Props {
  conversationId: string;
  assistantName: string;
}

/** What is shown while a reply streams: the branch up to the new turn, then the live draft. */
interface Live {
  base: MessageType[];
  pendingUser: string | null;
}

export function ChatView({ conversationId, assistantName }: Props) {
  const queryClient = useQueryClient();
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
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
        assistantName={assistantName}
        tokens={{ input: m.inputTokens, output: m.outputTokens }}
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
        <div className="mx-auto max-w-3xl space-y-4 px-4 py-6">
          {visible.length === 0 && !live?.pendingUser && (
            <p className="py-24 text-center text-zinc-500">Say something to {assistantName}.</p>
          )}
          {visible.map(renderMessage)}
          {live?.pendingUser && (
            <Message author="user" content={live.pendingUser} assistantName={assistantName} />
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
