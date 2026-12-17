import { defaultSettings, type Settings, settingsSchema } from "@marsh002/core";

const STORAGE_KEY = "marsh002_look";

/**
 * The last known look and name, used until the server has answered. Without it the start screen
 * would flash its defaults, such as a background the person turned off.
 */
export function readCachedLook(): Settings {
  try {
    const parsed = settingsSchema.safeParse(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}"));
    return parsed.success ? parsed.data : defaultSettings;
  } catch {
    return defaultSettings;
  }
}

export function writeCachedLook({ appearance, assistant }: Settings): void {
  const { name, logo, suggestions } = assistant;
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ appearance, assistant: { name, logo, suggestions } }),
    );
  } catch {
    /* localStorage unavailable or full */
  }
}
