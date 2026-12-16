import { z } from "zod";

export const messageRoleSchema = z.enum(["user", "assistant"]);

export const conversationSchema = z.object({
  id: z.string(),
  title: z.string(),
  createdAt: z.number(),
  updatedAt: z.number(),
  /** Leaf of the branch currently shown. */
  activeLeafId: z.string().nullable(),
});
export type Conversation = z.infer<typeof conversationSchema>;

export const messageSchema = z.object({
  id: z.string(),
  conversationId: z.string(),
  /** Parent message id: enables edit/regenerate branches later. */
  parentId: z.string().nullable(),
  role: messageRoleSchema,
  content: z.string(),
  model: z.string().nullable(),
  inputTokens: z.number().nullable(),
  outputTokens: z.number().nullable(),
  createdAt: z.number(),
});
export type Message = z.infer<typeof messageSchema>;

export const createConversationSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
});

export const updateConversationSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    activeLeafId: z.string().min(1).optional(),
  })
  .refine((v) => v.title !== undefined || v.activeLeafId !== undefined, {
    message: "Provide a title or an activeLeafId",
  });

export const sendMessageSchema = z.object({
  content: z.string().trim().min(1).max(100_000),
  parentId: z.string().nullable().optional(),
});
export type SendMessageInput = z.infer<typeof sendMessageSchema>;

/** Server-sent events emitted by POST /api/v1/conversations/:id/messages. */
export type ChatStreamEvent =
  | { type: "user"; message: Message }
  | { type: "text"; delta: string }
  | { type: "done"; message: Message }
  | { type: "error"; message: string };

export const listConversationsQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
});

export interface UsageSummary {
  allTime: { inputTokens: number; outputTokens: number; messages: number };
  month: { inputTokens: number; outputTokens: number; costUsd: number | null };
  limit: number | null;
  remaining: number | null;
}
