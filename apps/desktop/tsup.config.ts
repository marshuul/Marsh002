import { cpSync, existsSync } from "node:fs";
import { defineConfig } from "tsup";

export default defineConfig({
  entry: { main: "src/main.ts", preload: "src/preload.ts" },
  format: ["cjs"],
  platform: "node",
  target: "node22",
  clean: true,
  shims: true,
  noExternal: [/^@marsh002\//],
  external: ["electron", "better-sqlite3"],
  onSuccess: async () => {
    cpSync("../../packages/server/drizzle", "dist/drizzle", { recursive: true });
    if (existsSync("../web/dist")) cpSync("../web/dist", "dist/web", { recursive: true });
  },
});
