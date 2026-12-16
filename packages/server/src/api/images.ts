import type { ApiRequest, ApiResponse } from "../http.js";
import { decodeImage, RequestValidationError } from "./_lib/agent/requestValidation.js";
import { boundedBody, hasOnlyKeys, isRecord, validDocumentId } from "./_lib/apiProtection.js";
import { readImage, saveImage } from "./_lib/imageStore.js";

/** GET returns one picture; POST saves the picture of a message that is being sent. */
export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method === "GET") {
    const image = validDocumentId(req.query.id) ? readImage(req.query.id) : undefined;
    if (!image) {
      res.status(404).json({ error: "Image not found" });
      return;
    }
    res.statusCode = 200;
    res.setHeader("Content-Type", image.mimeType);
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.end(image.data);
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  if (!boundedBody(req, res, 2 * 1024 * 1024)) return;
  const { body } = req;
  if (
    !isRecord(body) ||
    !hasOnlyKeys(body, ["conversationId", "image"]) ||
    !validDocumentId(body.conversationId)
  ) {
    res.status(400).json({ error: "Invalid image" });
    return;
  }
  try {
    const image = decodeImage(body.image);
    if (!validDocumentId(image.id))
      throw new RequestValidationError(400, "invalid_image", "Invalid image id.");
    saveImage(body.conversationId, image);
    res.status(200).json({ ok: true });
  } catch (error) {
    if (!(error instanceof RequestValidationError)) throw error;
    res.status(error.status).json({ error: error.message });
  }
}
