import { readFileSync } from "node:fs";
import type { AgentResponsePart, CustomColorSet } from "@marsh002/core";
import { CUSTOM_COLOR_KEYS } from "@marsh002/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

// An in-memory IndexedDB, so the real local store runs unchanged.
const values = vi.hoisted(() => new Map<string, unknown>());
vi.mock("idb-keyval", () => ({
  get: async (key: string) => structuredClone(values.get(key)),
  set: async (key: string, value: unknown) => void values.set(key, structuredClone(value)),
  del: async (key: string) => void values.delete(key),
  delMany: async (keys: string[]) => {
    for (const key of keys) values.delete(key);
  },
  keys: async () => [...values.keys()],
  update: async (key: string, change: (value: unknown) => unknown) =>
    void values.set(key, change(values.get(key))),
}));

import { ACCENT_PALETTES } from "../src/lib/accentPalettes";
import {
  accountStoragePrefix,
  createAccountStorage,
  STORAGE_RESET_EVENT,
} from "../src/lib/accountStorage";
import {
  deleteConversation,
  getConversation,
  getIndex,
  renameConversation,
  saveConversation,
  setGeneratedConversationTitle,
} from "../src/lib/agentLocal";
import { finishResponseParts, reduceResponseParts } from "../src/lib/agentResponseParts";
import { createAgentWebSearchStore } from "../src/lib/agentWebSearchStore";
import { chatBidiProps } from "../src/lib/bidi";
import { applyCustomColors, mixHex } from "../src/lib/customColors";
import { importLogo, isSupportedPicture } from "../src/lib/logoImport";
import type { Conversation } from "../src/types/agent";
import AgentWorkingStatus from "../src/views/public/Chat/components/AgentWorkingStatus";
import {
  isDuplicatePaste,
  measurePastedContent,
} from "../src/views/public/Chat/lib/pasteDetection";

beforeEach(() => {
  values.clear();
  localStorage.clear();
});

describe("local chat store", () => {
  const original: Conversation = {
    id: "conversation",
    title: "New Chat",
    createdAt: 1,
    updatedAt: 1,
    messages: [{ id: "user", role: "user", content: "Run a Linux command", timestamp: 1 }],
  };

  it("keeps a queued message when the title arrives at the same moment", async () => {
    await saveConversation("owner", original);
    await Promise.all([
      setGeneratedConversationTitle("owner", original.id, "Running Linux commands"),
      saveConversation("owner", {
        ...original,
        messages: [
          ...original.messages,
          { id: "queued", role: "user", content: "And another", timestamp: 2, queued: true },
        ],
        updatedAt: 2,
      }),
    ]);
    const latest = await getConversation("owner", original.id);
    expect(latest?.title).toBe("Running Linux commands");
    expect(latest?.messages).toHaveLength(2);
    expect((await getIndex("owner"))[0]?.title).toBe(latest?.title);
  });

  it("never replaces a name the person chose", async () => {
    await saveConversation("owner", original);
    await renameConversation("owner", original.id, "My manual name");
    const attempt = await setGeneratedConversationTitle("owner", original.id, "Automatic");
    expect(attempt?.changed).toBe(false);
    expect((await getConversation("owner", original.id))?.title).toBe("My manual name");
  });

  it("removes a deleted chat from the list and the store", async () => {
    await saveConversation("owner", original);
    await deleteConversation("owner", original.id);
    expect(await getIndex("owner")).toEqual([]);
    expect(await getConversation("owner", original.id)).toBeNull();
  });
});

describe("web search toggle", () => {
  it("is shared by every open view and remembered", () => {
    const first = createAgentWebSearchStore(createAccountStorage("one"));
    const second = createAgentWebSearchStore(createAccountStorage("one"));
    const seen: boolean[] = [];
    const unsubscribe = first.subscribe(() => seen.push(first.getSnapshot()));
    second.setEnabled(true);
    expect(first.getSnapshot()).toBe(true);
    expect(createAgentWebSearchStore(createAccountStorage("two")).getSnapshot()).toBe(false);
    localStorage.removeItem(`${accountStoragePrefix("one")}agent-web-search-enabled`);
    window.dispatchEvent(new Event(STORAGE_RESET_EVENT));
    expect(seen).toEqual([true, false]);
    unsubscribe();
  });
});

describe("reply parts", () => {
  it("shows the working status only while a continuation is really expected", () => {
    let parts: AgentResponsePart[] = [
      { id: "call", type: "tool", name: "create_diagram", status: "complete" },
    ];
    expect(AgentWorkingStatus({ parts })).toBeNull();
    parts = reduceResponseParts(parts, { type: "continuation_started", callId: "call" });
    expect(AgentWorkingStatus({ parts })).not.toBeNull();
    expect(
      AgentWorkingStatus({
        parts: reduceResponseParts(parts, { type: "text_delta", text: "Done." }),
      }),
    ).toBeNull();
    expect(AgentWorkingStatus({ parts: finishResponseParts(parts) })).toBeNull();
  });
});

describe("text handling", () => {
  it("follows the majority script for direction", () => {
    expect(chatBidiProps("Explain photosynthesis in English, please.").dir).toBe("ltr");
    expect(chatBidiProps("شرح لي عملية التركيب الضوئي من فضلك").dir).toBe("rtl");
    expect(chatBidiProps("مرحبا, explain this lesson please").dir).toBe("ltr");
  });

  it("recognizes text that was already pasted", () => {
    const text = "a fairly long pasted line\n".repeat(60);
    const existing = [measurePastedContent(text, "one")];
    expect(isDuplicatePaste(existing, text)).toBe(true);
    expect(isDuplicatePaste(existing, `${text}!`)).toBe(false);
  });
});

describe("color palettes", () => {
  const css = readFileSync("src/styles/palettes.css", "utf8");
  it.each(ACCENT_PALETTES.map((palette) => palette.id))(
    "%s has a light and a dark version",
    (id) => {
      expect(css).toContain(`\n[data-color="${id}"] {`);
      expect(css).toContain(`\n.dark[data-color="${id}"] {`);
    },
  );

  it("turns custom colors into tokens for both themes and ignores anything else", () => {
    const set = Object.fromEntries(
      CUSTOM_COLOR_KEYS.map((key) => [key, "#336699"]),
    ) as CustomColorSet;
    applyCustomColors({ light: set, dark: { ...set, accent: "#ff0000" } });
    const style = document.getElementById("custom-colors")?.textContent ?? "";
    expect(style).toContain("--transparency:#3366994d");
    expect(style).toMatch(/\.dark\[data-color="custom"\]\{.*--color:#ff0000/);
    applyCustomColors({ light: { ...set, accent: "red}body{display:none" }, dark: set });
    expect(document.getElementById("custom-colors")).toBeNull();
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
  });
});

describe("logo files", () => {
  const bytes = (text: string) => Uint8Array.from(text, (character) => character.charCodeAt(0));
  it("goes by what is in the file, not by its name", () => {
    expect(isSupportedPicture(bytes("\x89PNG\r\n\x1a\n\0\0\0\r"))).toBe(true);
    expect(isSupportedPicture(bytes("\xff\xd8\xff\xe0"))).toBe(true);
    expect(isSupportedPicture(bytes("RIFF\0\0\0\0WEBP"))).toBe(true);
    expect(isSupportedPicture(bytes("<svg onload="))).toBe(false);
    expect(isSupportedPicture(bytes("GIF89a"))).toBe(false);
  });

  it("refuses the wrong file with a reason", async () => {
    const svg = new File(["<svg xmlns='x'/>"], "logo.png", { type: "image/png" });
    await expect(importLogo(svg)).rejects.toThrow(/PNG, JPEG or WebP/);
    const huge = new File([new Uint8Array(6 * 1024 * 1024)], "logo.png");
    await expect(importLogo(huge)).rejects.toThrow(/5 MB/);
  });
});
