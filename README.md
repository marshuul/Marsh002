# Marsh002

A local-first, bring-your-own-key chat shell for your own AI agent.

Give it an API key and a name for your assistant, and you get a fast chat UI with
conversation history, streaming replies, token usage, rate limits and themes. It
runs entirely on your machine: your chats live in a local SQLite file and your key
never reaches the browser.

![The Marsh002 start screen: the assistant's orb, a centered message box and suggestion chips](docs/images/screenshot-home.png)

<details>
<summary>More screenshots</summary>

![A conversation with a table, list and code block, with the version switcher on an edited message](docs/images/screenshot-chat.png)

![The same conversation in the light theme](docs/images/screenshot-chat-light.png)

</details>

_Shown with the built-in offline `echo` provider, which repeats your message back (so raw Markdown also shows in your own bubble). It needs no API key to try._

> **Status: early (0.1).** The foundation is in place and tested. See the
> [roadmap](docs/ROADMAP.md) for what's coming and what's missing.

## What works today

- Streaming chat with edit, regenerate and version switching (branches are stored as a message tree)
- Providers: Anthropic, any OpenAI-compatible API (OpenAI, Ollama, OpenRouter, xAI, Groq…), and an offline `echo` provider for trying it without a key
- Per-message token usage, monthly usage, cost estimates from your own prices, and a monthly token budget
- Conversation search, rename and delete, and code blocks with a copy button
- Configurable assistant name, system prompt, suggestion chips, light/dark theme and accent color
- Per-minute request limiting
- Web UI served by one local process, plus an Electron desktop app wrapping the same server

## Quick start

Requires Node.js 22+ and [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm build
node packages/server/dist/main.js
```

Open http://127.0.0.1:4317, open **Settings**, pick a provider, and paste your API key.
With the default `echo` provider the app works without any key.

For development with hot reload:

```bash
pnpm dev            # server on :4317 and web UI on :5173
pnpm dev:desktop    # Electron window pointing at the dev UI
```

## Configuration

Settings are edited in the UI and stored as JSON in the data directory.
Environment variables (see [.env.example](.env.example)):

| Variable                          | Purpose                                                                             |
| --------------------------------- | ----------------------------------------------------------------------------------- |
| `MARSH002_API_KEY`                | Provider key. Takes priority over a key saved in the UI.                            |
| `MARSH002_DATA_DIR`               | Where chats, settings and secrets are stored.                                       |
| `MARSH002_PORT` / `MARSH002_HOST` | Listen address (default `127.0.0.1:4317`).                                          |
| `MARSH002_ACCESS_TOKEN`           | Required for every API call. **Mandatory** if you listen on anything but localhost. |

## Security model

Marsh002 is built to run on your own machine. The server listens on localhost only,
rejects unexpected `Host` headers (DNS rebinding) and cross-site writes, keeps API keys
server-side in a `0600` file, validates every request body, and renders model output as
Markdown without raw HTML. Details and limits: [SECURITY.md](SECURITY.md) and
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## UI components

The interface is built on a small set of reusable components (dropdown, modal, tooltip, toast bars and a marquee
text). See [docs/COMPONENTS.md](docs/COMPONENTS.md).

## Project layout

```
apps/web        React 19 + Vite + Tailwind v4 UI
apps/desktop    Electron shell (runs the same server)
packages/core   Shared Zod schemas and the provider interface
packages/providers  Provider adapters (anthropic, openai-compatible, echo)
packages/server Hono + SQLite (Drizzle) server
```

## Contributing

Issues and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[Apache-2.0](LICENSE). The project name and logo are not covered by the license grant, see [NOTICE](NOTICE).
