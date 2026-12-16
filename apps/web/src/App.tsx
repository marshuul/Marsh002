import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router";
import { ChatView } from "./components/ChatView";
import { EmptyState } from "./components/EmptyState";
import { SettingsDialog } from "./components/SettingsDialog";
import { Sidebar } from "./components/Sidebar";
import { api } from "./lib/api";
import { formatUsageLine } from "./lib/format";
import { useTheme } from "./lib/theme";

function ChatRoute({ assistantName }: { assistantName: string }) {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const initial = (location.state as { initialMessage?: string } | null)?.initialMessage;
  if (!id) return <Navigate to="/" replace />;
  return (
    <ChatView
      key={id}
      conversationId={id}
      assistantName={assistantName}
      initialMessage={initial}
      // Clear the navigation state so a refresh doesn't send the message again.
      onInitialMessageSent={() => navigate(location.pathname, { replace: true, state: null })}
    />
  );
}

export function App() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const applyTheme = useTheme((s) => s.apply);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(search.trim()), 200);
    return () => clearTimeout(id);
  }, [search]);

  const settings = useQuery({
    queryKey: ["settings"],
    queryFn: async () => (await api.settings.$get()).json(),
  });
  const conversations = useQuery({
    queryKey: ["conversations", debouncedSearch],
    queryFn: async () => {
      const res = await api.conversations.$get({
        query: debouncedSearch ? { q: debouncedSearch } : {},
      });
      if (!res.ok) throw new Error("Failed to load conversations");
      return res.json();
    },
    placeholderData: (previous) => previous,
  });
  const usage = useQuery({
    queryKey: ["usage"],
    queryFn: async () => (await api.usage.$get()).json(),
  });

  const theme = settings.data?.settings.theme;
  useEffect(() => {
    if (theme) applyTheme(theme.mode, theme.accent);
  }, [theme, applyTheme]);

  const assistantName = settings.data?.settings.assistant.name ?? "Void";
  const suggestions = settings.data?.settings.assistant.suggestions ?? [];

  const startChat = async (initialMessage?: string) => {
    const res = await api.conversations.$post({ json: {} });
    if (!res.ok) return;
    const { conversation } = await res.json();
    await queryClient.invalidateQueries({ queryKey: ["conversations"] });
    navigate(`/c/${conversation.id}`, initialMessage ? { state: { initialMessage } } : undefined);
  };

  const remove = async (id: string) => {
    await api.conversations[":id"].$delete({ param: { id } });
    await queryClient.invalidateQueries({ queryKey: ["conversations"] });
    navigate("/");
  };

  return (
    <div className="flex h-full">
      <Sidebar
        assistantName={assistantName}
        conversations={conversations.data?.conversations ?? []}
        search={search}
        onSearch={setSearch}
        usageLine={usage.data ? formatUsageLine(usage.data) : undefined}
        onNew={() => navigate("/")}
        onDelete={remove}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      <main className="min-w-0 flex-1">
        <Routes>
          <Route
            path="/"
            element={
              <EmptyState
                assistantName={assistantName}
                suggestions={suggestions}
                onSend={(text) => startChat(text)}
              />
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
