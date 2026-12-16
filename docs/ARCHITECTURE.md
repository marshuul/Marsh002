# Architecture

```
 Browser / Electron window
        │  HTTP + SSE (same origin)
        ▼
  Hono server (packages/server)
   ├─ security middleware: Host/Origin guard, access token, rate limiter, headers
   ├─ routes /api/v1: settings, conversations, messages (stream), usage
   ├─ SQLite via Drizzle (conversations, messages tree)
   ├─ settings.json + secrets.json (0600) in the data dir
   └─ providers (packages/providers) ──► model APIs
```

## Key decisions

- **One process, two shells.** The web UI is static files served by the same server that the
  Electron app embeds, so there is a single codebase for both.
- **Shared contracts.** `packages/core` holds Zod schemas and the `ProviderAdapter`
  interface. The web client gets its types from the server's Hono route definitions.
- **Message tree.** Each message has a `parentId`; the thread sent to the model is built by
  walking parents. Edit/regenerate will create sibling branches without schema changes.
- **Migrations from day one.** Drizzle generates SQL migrations (`pnpm --filter @marsh002/server db:generate`)
  that run at startup.
- **Providers are small adapters.** They only stream text and usage; no vendor SDKs.

## Adding a provider

1. Implement `ProviderAdapter` in `packages/providers/src`.
2. Add the kind to `providerKindSchema` in `packages/core/src/config.ts`.
3. Register it in `createProvider` and add a test with a mocked `fetch`.

## Desktop notes

`better-sqlite3` is a native module. `electron-builder` rebuilds it for Electron when
packaging. In development the desktop shell loads the Node-run dev server instead of
embedding one, so the Node and Electron ABIs never clash.
