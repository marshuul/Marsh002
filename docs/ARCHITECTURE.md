# Architecture

```
 Browser or Electron window
   │  IndexedDB keeps every chat, so the app opens instantly
   │  HTTP, newline-delimited JSON for streaming (same origin)
   ▼
 Hono server (packages/server)
   ├─ guards: Host and Origin checks, optional access token, size limits, CSP
   ├─ /api/chat            validation → limits → reservation → provider → settlement
   ├─ /api/conversations   backup and history
   ├─ /api/images          pictures attached to messages
   ├─ /api/memories, /api/archives, /api/feedback, /api/settings
   ├─ marsh002.sqlite      chats, images, memories, archives, spending ledger, rate limits
   ├─ settings.json        everything from the Settings pages
   └─ secrets.json         API keys (0600), never sent to the browser
        │
        ▼
 Anthropic, OpenAI, xAI or an OpenAI-compatible server
```

## Key decisions

- **One server, two shells.** The web app is static files served by the same process that the
  Electron app embeds.
- **The browser works first, the server keeps it.** Chats are written to IndexedDB immediately and
  then backed up to SQLite. A failed backup is retried later, and a new browser loads its history
  from the server.
- **Replies are ordered parts.** Text, tool calls and artifacts arrive as events and are reduced
  into a list of parts (`agentResponseParts.ts`), so a diagram stays exactly where the assistant
  placed it.
- **Money is reserved before it is spent.** Each request reserves its worst-case cost, every
  provider call is recorded before it is sent, and the reservation is replaced by the real usage
  afterwards. A stopped reply books an estimate. After a crash the full reservation counts, because
  nothing is known about what the provider did.
- **A small document store on SQLite.** `documentStore.ts` gives the ledger, limits and memories
  serialized read-modify-write transactions over JSON documents.
- **Tools are loaded on demand.** Larger tool descriptions are only sent once the model asks for
  them, which keeps ordinary messages cheap.

## Where things are

| Path                                         | What it does                                        |
| -------------------------------------------- | --------------------------------------------------- |
| `packages/server/src/api/chat.ts`            | The chat endpoint, from validation to settlement    |
| `packages/server/src/api/_lib/agent`         | Policy, limits, pricing, ledger, deadlines          |
| `packages/server/src/api/_lib/providers`     | One adapter per provider protocol                   |
| `packages/server/src/api/_lib/tools`         | Tool definitions and their execution                |
| `apps/web/src/views/public/Chat/useAgent.ts` | Sending, streaming, queueing, editing and branching |
| `apps/web/src/lib/agentLocal.ts`             | The local chat store                                |
| `apps/web/src/components/ui`                 | Reusable interface components                       |

## Adding a provider

If it speaks the OpenAI chat format, one line does most of the work:

1. Add it to `COMPATIBLE_PROVIDERS` in `packages/core/src/providers.ts`, and to `models` in `config.ts`.
2. Add its key variable in `packages/server/src/storage.ts` and register it in `registry.ts`.
3. Describe it in `apps/web/src/lib/providers.ts` and add its logo to `ProviderLogo.tsx`.

A provider with its own protocol needs an adapter: implement `ProviderAdapter` in
`packages/server/src/api/_lib/providers`. Call `onProviderDispatch` before each billable request and
`onUsageCheckpoint` once the usage is known, and add a test with a mocked `fetch`.

## Desktop

The window loads the same server, started inside the app on a fixed local port with an access token
made at each launch. `better-sqlite3` ships one build per system that works in Node and Electron
alike. In development the window shows the dev server instead.

To release: raise the version in every `package.json`, move the changelog entries under it, and push
a tag such as `v0.3.0`. `.github/workflows/release.yml` builds and starts the app on all three
systems and prepares a draft release to review and publish.
