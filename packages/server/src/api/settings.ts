import { PROVIDER_IDS, providerIdSchema, settingsSchema } from "@marsh002/core";
import { z } from "zod";
import type { ApiRequest, ApiResponse } from "../http.js";
import { runtime } from "../runtime.js";
import { boundedBody } from "./_lib/apiProtection.js";

const keySchema = z.strictObject({
  provider: providerIdSchema.exclude(["echo"]),
  // Header-safe characters only: a key with a line break could otherwise corrupt the request.
  apiKey: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .regex(/^[\x21-\x7e]+$/)
    .nullable(),
});

function respond(res: ApiResponse): void {
  const { settings, secrets } = runtime();
  res.status(200).json({
    settings: settings.get(),
    keys: Object.fromEntries(PROVIDER_IDS.map((id) => [id, secrets.source(id)])),
  });
}

/** GET and PUT the settings. API keys are never part of a response, only where each one comes from. */
export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method === "PUT") {
    if (!boundedBody(req, res, 256 * 1024)) return;
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid settings",
        issues: parsed.error.issues.map(({ path, message }) => ({
          path: path.join("."),
          message,
        })),
      });
      return;
    }
    runtime().settings.set(parsed.data);
  } else if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  respond(res);
}

/** PUT saves one provider's key, or removes it when apiKey is null. */
export async function keyHandler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== "PUT") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  if (!boundedBody(req, res, 4 * 1024)) return;
  const parsed = keySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid API key" });
    return;
  }
  runtime().secrets.setApiKey(parsed.data.provider, parsed.data.apiKey);
  respond(res);
}
