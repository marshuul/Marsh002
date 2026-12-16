import type { ArchivedResponse } from "../types/archive";

async function request(init?: RequestInit): Promise<ArchivedResponse[]> {
  const response = await fetch("/api/archives", init);
  if (!response.ok) throw new Error(`Archive request failed (${response.status})`);
  return ((await response.json()) as { items: ArchivedResponse[] }).items;
}

const post = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export async function getArchivedIdsFromCloud(): Promise<string[]> {
  return (await request()).map((item) => item.message_id);
}

export async function archiveToCloud(item: ArchivedResponse): Promise<void> {
  await request(post({ action: "save", item }));
}

export async function unarchiveFromCloud(messageId: string): Promise<void> {
  await request(post({ action: "delete", messageId }));
}

export function getArchivesFromCloud(): Promise<ArchivedResponse[]> {
  return request();
}
