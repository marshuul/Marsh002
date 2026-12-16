import { useCallback, useMemo, useSyncExternalStore } from "react";
import { createAgentWebSearchStore } from "../lib/agentWebSearchStore";
import { useAccountStorage } from "./useAccountStorage";

export function useAgentWebSearch() {
  const storage = useAccountStorage();
  const store = useMemo(() => createAgentWebSearchStore(storage), [storage]);
  const webSearchEnabled = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const toggleWebSearch = useCallback(() => store.setEnabled(!store.getSnapshot()), [store]);
  return { webSearchEnabled, toggleWebSearch };
}
