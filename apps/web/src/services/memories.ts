/** Client layer for saved memories. The server writes them (the save_memory tool); the app reads and deletes. */

export interface StoredMemory {
  id: string;
  text: string;
  keywords: string[];
  createdAt: number;
  sourceConversationId?: string;
}

const MEMORIES_CHANGED_EVENT = "marsh002:memories-changed";

/** Ask every subscriber to re-read, e.g. after a reply that saved a memory. */
export function notifyMemoriesChanged(): void {
  window.dispatchEvent(new Event(MEMORIES_CHANGED_EVENT));
}

async function fetchMemories(): Promise<StoredMemory[]> {
  const response = await fetch("/api/memories");
  if (!response.ok) throw new Error(`Memories request failed (${response.status})`);
  return ((await response.json()) as { items: StoredMemory[] }).items;
}

/** Delivers the list now and after every change. `onData([])` when nothing is saved yet. */
export function subscribeMemories(
  onData: (items: StoredMemory[]) => void,
  onError?: (error: Error) => void,
): () => void {
  let active = true;
  const load = () => {
    fetchMemories().then(
      (items) => {
        if (active) onData(items);
      },
      (error: unknown) => {
        if (active) onError?.(error instanceof Error ? error : new Error(String(error)));
      },
    );
  };
  load();
  window.addEventListener(MEMORIES_CHANGED_EVENT, load);
  return () => {
    active = false;
    window.removeEventListener(MEMORIES_CHANGED_EVENT, load);
  };
}

export async function deleteMemory(memoryId: string): Promise<void> {
  const response = await fetch("/api/memories", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "delete", memoryId }),
  });
  if (!response.ok) throw new Error(`Delete memory request failed (${response.status})`);
  notifyMemoriesChanged();
}
