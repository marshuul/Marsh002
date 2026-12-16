import type { Message as MessageType } from "@marsh002/core";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface Props {
  author: MessageType["role"];
  content: string;
  assistantName: string;
  tokens?: { input: number | null; output: number | null };
}

export function Message({ author, content, assistantName, tokens }: Props) {
  const isUser = author === "user";
  return (
    <div className={isUser ? "flex justify-end" : "flex"}>
      <div
        className={
          isUser
            ? "max-w-[85%] rounded-2xl bg-zinc-200 px-4 py-2 dark:bg-zinc-800"
            : "max-w-[85%] px-1"
        }
      >
        {!isUser && <div className="mb-1 text-xs font-medium text-zinc-500">{assistantName}</div>}
        <div className="prose-chat break-words">
          {/* react-markdown does not render raw HTML, so model output cannot inject markup. */}
          <Markdown remarkPlugins={[remarkGfm]}>{content}</Markdown>
        </div>
        {!isUser && tokens?.output != null && (
          <div className="mt-1 text-xs text-zinc-500">
            {tokens.input ?? 0} in · {tokens.output} out tokens
          </div>
        )}
      </div>
    </div>
  );
}
