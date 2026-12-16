const SHEET_HISTORY_KEY = "__marsh002Sheet";

interface SheetHistoryEntry {
  onClose: () => void;
  isDismissible: () => boolean;
}

interface SheetHistoryGuard {
  id: string;
  href: string;
  state: unknown;
}

interface HistoryWrite {
  method: "push" | "replace";
  state: unknown;
  title: string;
  url?: string | URL | null;
}

const sheets: SheetHistoryEntry[] = [];
let guard: SheetHistoryGuard | null = null;
let removing: SheetHistoryGuard | null = null;
let queuedWrites: HistoryWrite[] = [];
let installed = false;
let nextId = 0;
let pushState: History["pushState"];
let replaceState: History["replaceState"];

function stateRecord(state: unknown): Record<string, unknown> {
  return typeof state === "object" && state !== null ? { ...state } : {};
}

function currentMarker(): unknown {
  return stateRecord(window.history.state)[SHEET_HISTORY_KEY];
}

function withoutMarker(state: unknown): unknown {
  const record = stateRecord(state);
  if (!(SHEET_HISTORY_KEY in record)) return state;
  delete record[SHEET_HISTORY_KEY];
  return record;
}

/** One same-URL entry protects the entire stack, so closing a lower sheet
 * never leaves extra Back presses between the visible sheet and the page. */
function ensureGuard(): void {
  if (!sheets.length || guard || removing) return;
  const existing = currentMarker();
  guard = {
    id: typeof existing === "string" ? existing : `sheet-${Date.now()}-${++nextId}`,
    href: window.location.href,
    state: withoutMarker(window.history.state),
  };
  if (existing !== guard.id) {
    // Keep the router state and all other application history state intact.
    pushState({ ...stateRecord(window.history.state), [SHEET_HISTORY_KEY]: guard.id }, "");
  }
}

function removeGuard(): void {
  if (!guard) return;
  if (currentMarker() === guard.id) {
    removing = guard;
    guard = null;
    window.history.back();
  } else {
    guard = null;
  }
}

function writeHistory(write: HistoryWrite): void {
  if (removing) {
    // history.back() is asynchronous. A link selected while closing a sheet
    // must be applied after that traversal, otherwise Back could undo the link.
    queuedWrites.push(write);
    return;
  }
  if (guard && currentMarker() === guard.id) {
    if (write.method === "push") {
      // Reuse the temporary sheet entry for the destination. Leaving it behind
      // would create a duplicate page when returning with Back later.
      guard = null;
      replaceState(withoutMarker(write.state), write.title, write.url);
      queueMicrotask(ensureGuard);
      return;
    }
    const href =
      write.url == null ? window.location.href : new URL(write.url, window.location.href).href;
    if (href !== guard.href) {
      queuedWrites.push(write);
      removeGuard();
      return;
    }
    guard.state = write.state;
    replaceState(
      { ...stateRecord(write.state), [SHEET_HISTORY_KEY]: guard.id },
      write.title,
      write.url,
    );
    return;
  }
  guard = null;
  const writeState = write.method === "push" ? pushState : replaceState;
  writeState(withoutMarker(write.state), write.title, write.url);
  queueMicrotask(ensureGuard);
}

function onPopState(event: PopStateEvent): void {
  if (!installed) return;
  if (removing) {
    const previous = removing;
    removing = null;
    if (window.location.href === previous.href && currentMarker() !== previous.id) {
      event.stopImmediatePropagation();
      replaceState(withoutMarker(previous.state), "");
      const writes = queuedWrites;
      queuedWrites = [];
      for (const write of writes) writeHistory(write);
      ensureGuard();
      return;
    }
    queuedWrites = [];
  }
  if (guard) {
    const previous = guard;
    guard = null;
    if (window.location.href === previous.href && currentMarker() !== previous.id) {
      // This same-URL traversal belongs to the overlay. Consume it before the
      // router can restore a stale page tree or cancel pending navigation.
      event.stopImmediatePropagation();
      replaceState(withoutMarker(previous.state), "");
      const top = sheets.at(-1);
      if (top?.isDismissible()) {
        sheets.pop();
        top.onClose();
      }
      ensureGuard();
      return;
    }
  }
  const marker = currentMarker();
  if (typeof marker === "string") {
    // Forward can revisit the temporary entry of an already closed sheet.
    // Consume it without reopening the sheet or leaving a duplicate page.
    event.stopImmediatePropagation();
    removing = {
      id: marker,
      href: window.location.href,
      state: withoutMarker(window.history.state),
    };
    window.history.back();
  }
}

/** Register only from the two bottom-sheet shells, never individual consumers. */
export function registerBottomSheetHistory(entry: SheetHistoryEntry): () => void {
  if (!installed) {
    installed = true;
    pushState = window.history.pushState.bind(window.history);
    replaceState = window.history.replaceState.bind(window.history);
    window.history.pushState = (state: unknown, title: string, url?: string | URL | null) => {
      writeHistory({ method: "push", state, title, url });
    };
    window.history.replaceState = (state: unknown, title: string, url?: string | URL | null) => {
      writeHistory({ method: "replace", state, title, url });
    };
  }
  sheets.push(entry);
  ensureGuard();
  return () => {
    const index = sheets.indexOf(entry);
    if (index === -1) return;
    sheets.splice(index, 1);
    if (!sheets.length) removeGuard();
  };
}

// Window listeners run in registration order, including capture listeners.
// Register before effects install the router's popstate listener.
// Otherwise removing a sheet's temporary entry restores the previous router
// tree and can cancel an in-flight language change before we consume the event.
if (typeof window !== "undefined") {
  window.addEventListener("popstate", onPopState, { capture: true });
}
