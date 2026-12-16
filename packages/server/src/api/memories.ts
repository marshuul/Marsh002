import type { ApiRequest, ApiResponse } from "../http.js";
import { LOCAL_USER_ID } from "../runtime.js";
import {
  boundedBody,
  enforceApiRateLimit,
  hasOnlyKeys,
  isRecord,
  validDocumentId,
} from "./_lib/apiProtection.js";
import { deleteMemory, getMemoriesDoc } from "./_lib/memory.js";

/** GET lists saved memories; POST {action:"delete", memoryId} removes one. Only the save_memory tool adds them. */
export default async function handler(req: ApiRequest, res: ApiResponse) {
  const uid = LOCAL_USER_ID;
  if (req.method === "GET") {
    res.status(200).json({ items: await getMemoriesDoc(uid) });
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  if (!boundedBody(req, res, 2 * 1024)) return;
  const body: unknown = req.body;
  if (!isRecord(body) || !hasOnlyKeys(body, ["action", "memoryId"]) || body.action !== "delete") {
    res.status(400).json({ error: "Unknown action." });
    return;
  }

  const { memoryId } = body;
  if (!validDocumentId(memoryId)) {
    res.status(400).json({ error: "memoryId is required." });
    return;
  }

  try {
    if (
      !(await enforceApiRateLimit(
        `memories:${uid}`,
        {
          windows: [
            { limit: 120, windowMs: 60_000 },
            { limit: 2_000, windowMs: 3_600_000 },
          ],
        },
        res,
      ))
    )
      return;
    const deleted = await deleteMemory(uid, memoryId);
    res.status(200).json({ ok: true, deleted });
  } catch (err) {
    console.error("deleteMemory failed:", err);
    res.status(500).json({ error: "Failed to delete memory." });
  }
}
