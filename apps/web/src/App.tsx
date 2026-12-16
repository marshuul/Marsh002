import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useNavigate, useParams } from "react-router";
import { ChatView } from "./components/ChatView";
import { SettingsDialog } from "./components/SettingsDialog";
import { Sidebar } from "./components/Sidebar";
import { api } from "./lib/api";
import { useTheme } from "./lib/theme";

function ChatRoute({ assistantName }: { assistantName: string }) {
  const { id } = useParams();
  return id ? (
    <ChatView key={id} conversationId={id} assistantName={assistantName} />
  ) : (
    <Navigate to="/" replace />
  );
}

export function App() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const applyTheme = useTheme((s) => s.apply);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const settings = useQuery({
    queryKey: ["settings"],
    queryFn: async () => (await api.settings.$get()).json(),
  });
  const conversations = useQuery({
    queryKey: ["conversations"],
    queryFn: async () => (await api.conversations.$get()).json(),
  });

  const theme = settings.data?.settings.theme;
  useEffect(() => {
    if (theme) applyTheme(theme.mode, theme.accent);
  }, [theme, applyTheme]);

  const assistantName = settings.data?.settings.assistant.name ?? "Void";

  const newChat = async () => {
    const res = await api.conversations.$post({ json: {} });
    if (!res.ok) return;
    const { conversation } = await res.json();
    await queryClient.invalidateQueries({ queryKey: ["conversations"] });
    navigate(`/c/${conversation.id}`);
  };

  const remove = async (id: string) => {
    await api.conversations[":id"].$delete({ param: { id } });
    await queryClient.invalidateQueries({ queryKey: ["conversations"] });
    navigate("/");
  };

  return (
    <div className="flex h-full">
      <Sidebar
        conversations={conversations.data?.conversations ?? []}
        onNew={newChat}
        onDelete={remove}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      <main className="min-w-0 flex-1">
        <Routes>
          <Route
            path="/"
            element={
              <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
                <h1 className="text-3xl font-semibold">{assistantName}</h1>
                <p className="text-zinc-500">Start a new chat, or open one from the sidebar.</p>
                <button
                  type="button"
                  onClick={newChat}
                  className="rounded-lg bg-[var(--accent)] px-4 py-2 font-medium text-white"
                >
                  New chat
                </button>
              </div>
            }
          />
          <Route path="/c/:id" element={<ChatRoute assistantName={assistantName} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
