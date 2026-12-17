#!/usr/bin/env node
// Starts the packaged desktop app the way a person would, sends a message in demo mode, restarts it
// and checks the chat is still there. Usage: node scripts/smoke-desktop.mjs <path to the app> [flags]
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [executable, ...flags] = process.argv.slice(2);
const dataDir = mkdtempSync(join(tmpdir(), "marsh002-smoke-"));
const PORT = 9334;
/** The whole process tree, since an AppImage starts the real app as a child. */
let running;
function stop() {
  if (!running || running.exitCode !== null) return;
  try {
    if (process.platform === "win32")
      spawnSync("taskkill", ["/pid", String(running.pid), "/T", "/F"]);
    else process.kill(-running.pid, "SIGKILL");
  } catch {
    // Already gone.
  }
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function launch() {
  const app = spawn(
    executable,
    [`--remote-debugging-port=${PORT}`, `--user-data-dir=${join(dataDir, "profile")}`, ...flags],
    {
      env: { ...process.env, MARSH002_DATA_DIR: join(dataDir, "data") },
      stdio: "inherit",
      detached: process.platform !== "win32",
    },
  );
  running = app;
  const exited = new Promise((resolve) => app.once("exit", resolve));
  let page;
  for (let attempt = 0; attempt < 120 && !page; attempt += 1) {
    await sleep(500);
    const targets = await fetch(`http://127.0.0.1:${PORT}/json`)
      .then((response) => response.json())
      .catch(() => []);
    page = targets.find((target) => target.type === "page" && target.url.startsWith("http"));
  }
  if (!page) throw new Error("The window never opened.");
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let id = 0;
  const waiting = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    waiting.get(message.id)?.(message.result);
    waiting.delete(message.id);
  };
  const command = (method, params = {}) =>
    new Promise((resolve) => {
      id += 1;
      waiting.set(id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) =>
    (await command("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }))
      ?.result?.value;
  const until = async (what, expression) => {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      if (await evaluate(expression)) return console.log(`ok: ${what}`);
      await sleep(500);
    }
    const state = await evaluate(
      "JSON.stringify({ focus: document.hasFocus(), visible: document.visibilityState, draft: document.querySelector('textarea')?.value, text: document.body.innerText.slice(0, 600) })",
    );
    throw new Error(`Timed out: ${what}\n${state}`);
  };
  // Nobody clicks on the window on a build machine, so it would never count as focused.
  await command("Emulation.setFocusEmulationEnabled", { enabled: true });
  const close = async () => {
    void command("Browser.close");
    await Promise.race([exited, sleep(10_000).then(stop)]);
  };
  return { command, evaluate, until, close, url: page.url };
}

try {
  const first = await launch();
  await first.until("the start screen is shown", "!!document.querySelector('textarea')");
  await first.evaluate("document.querySelector('textarea').focus()");
  await first.command("Input.insertText", { text: "hello from the desktop" });
  await sleep(500);
  // A freshly started virtual screen can swallow the first key press, so press until it arrives.
  for (let press = 0; press < 5; press += 1) {
    for (const type of ["keyDown", "keyUp"])
      await first.command("Input.dispatchKeyEvent", {
        type,
        key: "Enter",
        code: "Enter",
        windowsVirtualKeyCode: 13,
        ...(type === "keyDown" ? { text: "\r" } : {}),
      });
    await sleep(1_000);
    if (!(await first.evaluate("document.querySelector('textarea')?.value"))) break;
  }
  await first.until("a reply arrives", "/demo mode/.test(document.body.innerText)");
  await sleep(4_000);
  await first.close();

  const second = await launch();
  if (new URL(second.url).origin !== new URL(first.url).origin)
    throw new Error("The address changed between launches.");
  await second.until(
    "the chat reopens after a restart",
    "/hello from the desktop/.test(document.body.innerText) && /demo mode/.test(document.body.innerText)",
  );
  if (process.env.SMOKE_SCREENSHOT) {
    const { writeFileSync } = await import("node:fs");
    const { data } = await second.command("Page.captureScreenshot", { format: "png" });
    writeFileSync(process.env.SMOKE_SCREENSHOT, Buffer.from(data, "base64"));
  }
  await second.close();
  console.log("The desktop app works.");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  stop();
  await sleep(1_000);
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  process.exit();
}
