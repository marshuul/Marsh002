/**
 * Session-only, in-memory cache of compressed image data URLs, keyed by
 * `ImageAttachmentMeta.id`. This is deliberately a plain module-level Map, NOT
 * IndexedDB/localStorage/the server — the whole point is that image bytes never
 * touch any persistent store (cost + storage-limit reasons, see useAgent.ts and
 * ChatMessage.tsx). It lives only as long as this tab's JS heap: a refresh,
 * new tab, or long-running session eviction loses it, at which point the UI
 * falls back to a "lost image" placeholder using the metadata that WAS
 * persisted (id/name/size/mimeType).
 */

const cache = new Map<string, string>();

export function setCachedImage(id: string, dataUrl: string): void {
  cache.set(id, dataUrl);
}

export function getCachedImage(id: string): string | undefined {
  return cache.get(id);
}

export function deleteCachedImage(id: string): void {
  cache.delete(id);
}
