import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "./start.js";

const here = dirname(fileURLToPath(import.meta.url));
const candidates = [
  process.env.MARSH002_WEB_ROOT,
  join(here, "../../../apps/web/dist"),
  join(here, "web"),
];
const webRoot = candidates.find(
  (p): p is string => Boolean(p) && existsSync(join(p as string, "index.html")),
);

const host = process.env.MARSH002_HOST ?? "127.0.0.1";
const accessToken = process.env.MARSH002_ACCESS_TOKEN || undefined;
if (host !== "127.0.0.1" && host !== "localhost" && !accessToken) {
  console.error("Refusing to listen beyond localhost without MARSH002_ACCESS_TOKEN set.");
  process.exit(1);
}

const server = await startServer({
  host,
  port: Number(process.env.MARSH002_PORT ?? 4317),
  accessToken,
  webRoot,
  allowedOrigins: ["http://localhost:5173", "http://127.0.0.1:5173"],
});
console.log(`Marsh002 running at ${server.url}`);
console.log(`Data directory: ${server.dataDir}`);
if (!webRoot) console.log("Web UI not built yet: run `pnpm build` or `pnpm dev`.");

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void server.close().then(() => process.exit(0));
  });
}
