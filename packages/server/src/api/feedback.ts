import { z } from "zod";
import type { ApiRequest, ApiResponse } from "../http.js";
import { getDocumentStore, LOCAL_USER_ID } from "../runtime.js";
import { boundedBody } from "./_lib/apiProtection.js";

const feedbackSchema = z.strictObject({
  messageId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  type: z.enum(["like", "dislike"]),
  prompt: z.string().max(65_536),
  response: z.string().max(262_144),
  categories: z.array(z.string().max(64)).max(10).optional(),
  comment: z.string().max(4_000).optional(),
  timestamp: z.number().int().nonnegative(),
});

/** POST stores one reaction locally. Reacting again to the same message replaces it. */
export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  if (!boundedBody(req, res, 1024 * 1024)) return;
  const parsed = feedbackSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid feedback" });
    return;
  }
  await getDocumentStore()
    .doc(`users/${LOCAL_USER_ID}/feedback/${parsed.data.messageId}`)
    .set(parsed.data);
  res.status(200).json({ ok: true });
}
