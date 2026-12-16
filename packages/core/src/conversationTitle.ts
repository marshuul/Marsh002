const placeholderTitles = new Set([
  "",
  "new chat",
  "nouveau chat",
  "nouvelle conversation",
  "محادثة جديدة",
  "دردشة جديدة",
  "chat.newchat",
]);
export function normalizeConversationTitle(value: unknown): string {
  return typeof value === "string"
    ? value
        .replace(/<\/?chat_title>/gi, "")
        .replace(/[\p{Cc}\p{Cf}]/gu, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80)
    : "";
}
export function isDefaultConversationTitle(value: string): boolean {
  return placeholderTitles.has(normalizeConversationTitle(value).toLocaleLowerCase());
}
/** Zero additional model requests when a provider omits optional text metadata. */
export function fallbackConversationTitle(content: string): string {
  const text =
    content
      .split(/\[Attached file:|\[Pasted content\]/i)[0]
      .split(/\r?\n/)
      .find((line) => line.trim()) ?? "";
  if (/\b(?:password|secret|api.?key|access.?token)\s*[:=]/i.test(text))
    return "Account configuration";
  const cleaned = text
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/^[#*>`\s]+/, "")
    .replace(/^(?:(?:hey|hi|hello)[,\s]+)?(?:can|could|would|will)\s+you\s+(?:please\s+)?/i, "")
    .replace(/^please\s+/i, "")
    .trim()
    .split(/\s+/)
    .slice(0, 9)
    .join(" ");
  const title = normalizeConversationTitle(cleaned);
  return title ? title[0].toLocaleUpperCase() + title.slice(1) : "Untitled conversation";
}
