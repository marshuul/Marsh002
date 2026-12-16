import { homedir } from "node:os";
import { join } from "node:path";

/** Resolves where Marsh002 stores chats, settings and secrets. */
export function resolveDataDir(env: NodeJS.ProcessEnv = process.env): string {
  if (env.MARSH002_DATA_DIR) return env.MARSH002_DATA_DIR;
  const home = homedir();
  switch (process.platform) {
    case "win32":
      return join(env.APPDATA ?? join(home, "AppData", "Roaming"), "marsh002");
    case "darwin":
      return join(home, "Library", "Application Support", "marsh002");
    default:
      return join(env.XDG_DATA_HOME ?? join(home, ".local", "share"), "marsh002");
  }
}
