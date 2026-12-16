import { randomBytes } from "node:crypto";
import { join } from "node:path";
import {
  type RunningServer,
  resolveDataDir,
  type StartOptions,
  startServer,
} from "@marsh002/server";
import { app, BrowserWindow, desktopCapturer, Menu, session, shell } from "electron";

const devUrl = process.env.MARSH002_DEV_URL;
/**
 * Browser storage belongs to an address, port included. Always using the same port keeps drafts,
 * the open chat and the window's preferences between launches.
 */
const PREFERRED_PORT = 43172;
let server: RunningServer | null = null;
let origin = "";

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

async function boot(): Promise<string> {
  if (devUrl) return devUrl; // dev: use the server started with `pnpm dev`
  const accessToken = randomBytes(32).toString("hex");
  // The same folder as the command-line server, so both show the same chats.
  const options: StartOptions = {
    dataDir: resolveDataDir(),
    accessToken,
    webRoot: join(__dirname, "web"),
  };
  server = await startServer({ ...options, port: PREFERRED_PORT }).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code !== "EADDRINUSE") throw error;
      return startServer({ ...options, port: 0 });
    },
  );
  // Attach the per-launch token to API calls so the UI never handles it.
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: [`${server.url}/api/*`] },
    (details, callback) => {
      callback({
        requestHeaders: { ...details.requestHeaders, Authorization: `Bearer ${accessToken}` },
      });
    },
  );
  // "Take a screenshot" in the composer: the system's own picker where there is one.
  session.defaultSession.setDisplayMediaRequestHandler(
    (_request, callback) => {
      void desktopCapturer.getSources({ types: ["screen"] }).then(
        ([screen]) => callback(screen ? { video: screen } : {}),
        () => callback({}),
      );
    },
    { useSystemPicker: true },
  );
  return server.url;
}

/** Right-click menu for text. Electron has none of its own. */
function addContextMenu(win: BrowserWindow): void {
  win.webContents.on("context-menu", (_event, { editFlags, isEditable, selectionText, ...at }) => {
    if (!isEditable && !selectionText) return;
    const suggestions = at.dictionarySuggestions.map((word) => ({
      label: word,
      click: () => win.webContents.replaceMisspelling(word),
    }));
    Menu.buildFromTemplate([
      ...suggestions,
      ...(suggestions.length ? [{ type: "separator" as const }] : []),
      ...(isEditable ? [{ role: "cut" as const, enabled: editFlags.canCut }] : []),
      { role: "copy", enabled: editFlags.canCopy },
      ...(isEditable ? [{ role: "paste" as const, enabled: editFlags.canPaste }] : []),
      { type: "separator" },
      { role: "selectAll" },
    ]).popup({ window: win });
  });
}

function createWindow(url: string): BrowserWindow {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 380,
    minHeight: 480,
    backgroundColor: "#111116",
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.once("ready-to-show", () => win.show());

  // Only the app's own origin may load in this window; links open in the system browser.
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    if (/^https?:\/\//i.test(target)) void shell.openExternal(target);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, target) => {
    if (new URL(target).origin !== origin) event.preventDefault();
  });

  addContextMenu(win);
  void win.loadURL(url);
  return win;
}

app.on("second-instance", () => {
  const [win] = BrowserWindow.getAllWindows();
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app
  .whenReady()
  .then(async () => {
    const url = await boot();
    origin = new URL(url).origin;
    createWindow(url);
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow(url);
    });
  })
  .catch((err: unknown) => {
    console.error(err);
    app.quit();
  });

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  void server?.close();
});
