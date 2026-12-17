# Marsh002

A chat app for your own AI assistant. Any model, your name and logo on it, and your chats stay on your
computer.

- **Yours.** Chats live in a file on your machine. Messages only go to the provider you pick, and your
  API key never reaches the browser.
- **Any AI, one place.** Gemini, Claude, GPT and Grok with your own key, hundreds more through
  OpenRouter, or free models on your own computer with Ollama.
- **Made to be changed.** Its name, logo, colors and fonts, down to what it says while it's thinking.

![The start screen, with the assistant's ring, a message box and suggestion chips](docs/images/home.webp)

<details>
<summary>More screenshots</summary>

![A reply with highlighted code and a table](docs/images/chat.webp)

![A diagram the assistant drew inside its reply](docs/images/diagram.webp)

![The same conversation in the light theme](docs/images/chat-light.webp)

![The model menu: models, effort and a searchable list of everything](docs/images/models.webp)

![Choosing a provider from the menu](docs/images/providers.webp)

![Color palettes and fonts in the Customizations page](docs/images/customizations.webp)

</details>

_The replies and model lists in these screenshots are samples from a local test server._

> **Status: early (0.5).** Gemini has been tried with a real account: chat, images and diagrams. The other
> providers are tested against simulated replies. If one breaks with your account, please
> [open an issue](https://github.com/marshuul/Marsh002/issues). See the [roadmap](docs/ROADMAP.md).

## Features

**Chat**

- Streaming replies with Stop, a message queue, and drafts that survive a refresh
- Edit a message or regenerate a reply, and switch between the versions
- Images, PDF, Word, PowerPoint and text files, screenshots, drag and drop, and long pastes as cards
- Highlighted code, math, tables and diagrams, and an image viewer with zoom
- Temporary chats that are never saved

**Your assistant**

- Its own name, logo, instructions, suggestion chips and thinking words
- A memory you can read and delete, and recall of past chats
- Tools for diagrams, quick questions with clickable answers, and live web search where the provider has it

**Control**

- OpenAI, Anthropic, Gemini, xAI, OpenRouter, Groq, Mistral, DeepSeek, Ollama, LM Studio, or any server
  that speaks the OpenAI chat format
- One menu to switch between models from every provider you use, with an effort level where the model
  supports it
- A monthly spending limit that is checked before each request, and message limits per minute and hour
- Token and timing details for every reply
- Light and dark themes, 47 color palettes, your own custom theme, and fonts for the app and the conversation
- Switches for the floating sidebar and every animation, if you want it calm or fast

## Download

Get the desktop app for Windows, macOS or Linux from the
[latest release](https://github.com/marshuul/Marsh002/releases/latest). The files are not signed yet,
so your system shows a warning the first time. The release page explains how to get past it.

The app opens in a demo mode that repeats what you send, so you can look around without a key. To
connect a real model, open **Settings → Providers**.

## Run from source

You need Node.js 22 or newer and [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm build
node packages/server/dist/main.js
```

Open http://127.0.0.1:4317. The desktop app and this server use the same folder, so both show the
same chats.

For development with hot reload:

```bash
pnpm dev            # server on :4317 and web UI on :5173
pnpm dev:desktop    # Electron window that shows the dev UI
```

## Configuration

Everything is edited in Settings. Environment variables (see [.env.example](.env.example)) cover the rest:

| Variable                                                   | Purpose                                                                            |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, … | Provider keys. They win over a key saved in Settings. Full list in `.env.example`. |
| `MARSH002_COMPATIBLE_API_KEY`                              | Key for the custom server, if it needs one.                                        |
| `MARSH002_DATA_DIR`                                        | Where chats, settings and keys are stored.                                         |
| `MARSH002_PORT` / `MARSH002_HOST`                          | Listen address (default `127.0.0.1:4317`).                                         |
| `MARSH002_ACCESS_TOKEN`                                    | Required for every API call. **Mandatory** beyond localhost.                       |

## Security

Marsh002 is built to run on your own machine. The server listens on localhost only, rejects
unexpected `Host` headers and cross-site writes, keeps keys server-side in a `0600` file, validates
every request, and renders replies as Markdown without raw HTML. The details and the limits are in
[SECURITY.md](SECURITY.md).

## Project layout

```
apps/web         React 19 + Vite + Tailwind interface
apps/desktop     Electron shell that runs the same server
packages/core    Settings schema and types shared by both sides
packages/server  Hono + SQLite server: chat, providers, tools, limits, history
```

More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/COMPONENTS.md](docs/COMPONENTS.md).

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[Apache-2.0](LICENSE). The project name and logo are not covered by the license grant, see
[NOTICE](NOTICE). Fonts and icons are listed in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
