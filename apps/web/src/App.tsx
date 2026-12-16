import { lazy, Suspense, useCallback, useMemo } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import ButtonClickEffect from "./components/ui/ButtonClickEffect";
import MshCandybarHost from "./components/ui/candyBar/MshCandybarHost";
import { AgentLayoutContext } from "./contexts/AgentLayoutContext";
import { AuthProvider } from "./contexts/AuthContext";
import { ImageViewerProvider } from "./contexts/ImageViewerContext";
import { usePersistedState } from "./hooks/usePersistedState";
import { useVisualViewport } from "./hooks/useVisualViewport";
import AgentLayout from "./views/public/Chat/AgentLayout";
import AgentProvider from "./views/public/Chat/AgentProvider";
import Chat from "./views/public/Chat/Chat";

const AgentChats = lazy(() => import("./views/public/Chat/AgentChats"));
const AgentArchives = lazy(() => import("./views/public/Chat/AgentArchives"));
const SettingsView = lazy(() => import("./views/Settings/SettingsView"));

function Workspace() {
  useVisualViewport();
  const [agentSidebarCollapsed, setAgentSidebarCollapsed] = usePersistedState(
    "marsh002.sidebarCollapsed",
    false,
  );
  const [agentSidebarWidth, setAgentSidebarWidth] = usePersistedState("marsh002.sidebarWidth", 240);
  const closeAgentSidebar = useCallback(
    () => setAgentSidebarCollapsed(true),
    [setAgentSidebarCollapsed],
  );
  const layout = useMemo(
    () => ({
      closeAgentSidebar,
      agentSidebarCollapsed,
      setAgentSidebarCollapsed,
      agentSidebarWidth,
      setAgentSidebarWidth,
    }),
    [
      closeAgentSidebar,
      agentSidebarCollapsed,
      setAgentSidebarCollapsed,
      agentSidebarWidth,
      setAgentSidebarWidth,
    ],
  );
  return (
    <AgentLayoutContext.Provider value={layout}>
      <main
        data-workspace
        className="h-[100dvh] overflow-hidden bg-[var(--white)]"
        style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
      >
        <AgentProvider>
          <AgentLayout>
            <Suspense fallback={null}>
              <Routes>
                <Route path="/" element={<Chat />} />
                <Route path="/chats" element={<AgentChats />} />
                <Route path="/archives" element={<AgentArchives />} />
                <Route path="/settings/:page?" element={<SettingsView />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </AgentLayout>
        </AgentProvider>
      </main>
      <ButtonClickEffect />
    </AgentLayoutContext.Provider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <MshCandybarHost />
      <AuthProvider>
        <ImageViewerProvider>
          <Workspace />
        </ImageViewerProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
