import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { type RunningServer, startServer } from "@marsh002/server";
import { app, BrowserWindow, session, shell } from "electron";

const devUrl = process.env.MARSH002_DEV_URL;
let server: RunningServer | null = null;
let origin = "";

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

async function boot(): Promise<string> {
  if (devUrl) return devUrl; // dev: use the server started with `pnpm dev`
  const accessToken = randomBytes(32).toString("hex");
  server = await startServer({
    dataDir: app.getPath("userData"),
    port: 0,
    accessToken,
    webRoot: join(__dirname, "web"),
  });
  // Attach the per-launch token to API calls so the UI never handles it.
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: [`${server.url}/api/*`] },
    (details, callback) => {
      callback({
        requestHeaders: { ...details.requestHeaders, Authorization: `Bearer ${accessToken}` },
      });
    },
  );
  return server.url;
}

function createWindow(url: string): BrowserWindow {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 720,
    minHeight: 480,
    backgroundColor: "#09090b",
    show: false,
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
    if (target.startsWith("https://")) void shell.openExternal(target);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, target) => {
    if (new URL(target).origin !== origin) event.preventDefault();
  });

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
