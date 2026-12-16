import type { NormalizedStreamEvent } from "./types.js";

const OPEN = "<chat_title>";
const CLOSE = "</chat_title>";

export const CONVERSATION_TITLE_INSTRUCTION = `First-turn metadata: write a natural descriptive 4-9 word title summarizing the user's topic and goal, at most 80 characters, in their language. For any tool call put it in conversationTitle; otherwise start text with <chat_title>title</chat_title>, then answer normally. Examples: "Hello" -> "Getting started together"; "Fix Bash commands" -> "Fixing Linux shell command execution". No copied greetings, invented specifics or title markup in tool prose.`;

/** Only buffers the small initial metadata prefix, never the actual answer. */
export class ConversationTitleStream {
  private buffer = "";
  private finished = false;
  private discardingHeader = false;

  push(text: string): NormalizedStreamEvent[] {
    if (this.finished) return text ? [{ type: "text_delta", text }] : [];
    this.buffer += text;
    if (this.discardingHeader) {
      const end = this.buffer.indexOf(CLOSE);
      const newline = this.buffer.indexOf("\n");
      if (end >= 0 || newline >= 0) {
        const remainder = this.buffer.slice(end >= 0 ? end + CLOSE.length : newline + 1);
        this.buffer = "";
        this.finished = true;
        return remainder ? [{ type: "text_delta", text: remainder }] : [];
      }
      this.buffer = this.buffer.slice(-(CLOSE.length - 1));
      return [];
    }
    const value = this.buffer.trimStart();
    if (OPEN.startsWith(value)) return [];
    if (!value.startsWith(OPEN)) return this.flush();
    const end = value.indexOf(CLOSE, OPEN.length);
    if (end < 0) {
      if (value.includes("\n")) return this.flush();
      if (value.length <= 160) return [];
      // Discard oversized metadata with bounded memory until its end or newline.
      this.discardingHeader = true;
      this.buffer = value.slice(-(CLOSE.length - 1));
      return [];
    }
    this.finished = true;
    this.buffer = "";
    const title = value.slice(OPEN.length, end).replace(/\s+/g, " ").trim().slice(0, 80);
    const remainder = value.slice(end + CLOSE.length).replace(/^\s*\n/, "");
    return [
      ...(title ? [{ type: "title" as const, title }] : []),
      ...(remainder ? [{ type: "text_delta" as const, text: remainder }] : []),
    ];
  }

  flush(): NormalizedStreamEvent[] {
    if (!this.buffer) return [];
    this.finished = true;
    const text = this.buffer;
    this.buffer = "";
    const value = text.trimStart();
    if (this.discardingHeader || OPEN.startsWith(value) || value.startsWith(OPEN)) {
      const newline = text.indexOf("\n");
      const remainder = newline >= 0 ? text.slice(newline + 1) : "";
      return remainder ? [{ type: "text_delta", text: remainder }] : [];
    }
    return text ? [{ type: "text_delta", text }] : [];
  }
}
