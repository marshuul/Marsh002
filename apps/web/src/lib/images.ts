import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { ImageAttachmentMeta } from "../types/agent";

/**
 * Pictures attached to messages. Conversations only store a picture's name and id; the picture
 * itself is kept by the local server and held in memory here once it has been shown.
 */
const images = new Map<string, string>();
const missing = new Set<string>();
const loading = new Map<string, Promise<string | undefined>>();
const listeners = new Set<() => void>();
let version = 0;

function changed(): void {
  version += 1;
  for (const listener of listeners) listener();
}

/** Makes a picture available right away. Temporary chats stop here, so nothing is written to disk. */
export function rememberImage(id: string, dataUrl: string): void {
  images.set(id, dataUrl);
  missing.delete(id);
  changed();
}

export const getImage = (id: string): string | undefined => images.get(id);

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Loads a saved picture once. Resolves to undefined when it no longer exists or can't be reached. */
export function loadImage(id: string): Promise<string | undefined> {
  const known = images.get(id);
  if (known || missing.has(id)) return Promise.resolve(known);
  const pending = loading.get(id);
  if (pending) return pending;
  const request = fetch(`/api/images?id=${encodeURIComponent(id)}`)
    .then(async (response) => {
      if (response.status === 404) {
        missing.add(id);
        changed();
        return undefined;
      }
      if (!response.ok) throw new Error(`Image request failed (${response.status})`);
      const dataUrl = await toDataUrl(await response.blob());
      rememberImage(id, dataUrl);
      return dataUrl;
    })
    .catch((error: unknown) => {
      console.warn("[images] load failed:", error);
      return undefined;
    })
    .finally(() => loading.delete(id));
  loading.set(id, request);
  return request;
}

/** Saves a picture with its conversation, so it is still there after a refresh or in another window. */
export async function saveImage(
  conversationId: string,
  image: Pick<ImageAttachmentMeta, "id" | "name" | "mimeType"> & { dataUrl: string },
): Promise<void> {
  const body = JSON.stringify({
    conversationId,
    image: {
      id: image.id,
      name: image.name.slice(0, 255),
      mimeType: image.mimeType,
      data: image.dataUrl.slice(image.dataUrl.indexOf(",") + 1),
    },
  });
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch("/api/images", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    }).catch(() => null);
    if (response?.ok) return;
    if (attempt === 2 || (response && response.status < 500))
      throw new Error(`Image save failed (${response?.status ?? "offline"})`);
    await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
  }
}

export interface MessageImage extends ImageAttachmentMeta {
  dataUrl?: string;
  /** The picture is really gone, rather than still loading. */
  missing: boolean;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const getVersion = () => version;
const NONE: ImageAttachmentMeta[] = [];

/** A message's pictures, loading the ones that are not in memory yet. */
export function useMessageImages(metas: ImageAttachmentMeta[] = NONE): MessageImage[] {
  const current = useSyncExternalStore(subscribe, getVersion);
  useEffect(() => {
    for (const { id } of metas) void loadImage(id);
  }, [metas]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `current` changes when a picture arrives
  return useMemo(
    () =>
      metas.map((meta) => ({
        ...meta,
        dataUrl: images.get(meta.id),
        missing: missing.has(meta.id),
      })),
    [metas, current],
  );
}
