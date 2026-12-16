export type FeedbackType = "like" | "dislike";

export interface FeedbackPayload {
  messageId: string;
  type: FeedbackType;
  prompt: string;
  response: string;
  categories?: string[];
  comment?: string;
  timestamp: number;
}

/** Stored in the local database only. Changing a reaction replaces the earlier one. */
export async function submitFeedback(payload: FeedbackPayload): Promise<void> {
  const response = await fetch("/api/feedback", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(`Feedback request failed (${response.status})`);
}
