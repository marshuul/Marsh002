# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.5.0] - 2026-12-17

Models: pick any of them from one menu, and choose how long they think.

### Added

- One button at the message box for the model and its effort. Its menu has the provider's main
  models, models from other providers, the effort levels the model supports, and a searchable list
  of everything
- Models that can't be used right now say why, such as when Ollama isn't running
- Pick a model from the provider's own list in Settings
- Response details show how long the first word took, the total time, and tokens spent on thinking

### Changed

- The AI notice below the message box is shorter

### Fixed

- Thinking that Gemini doesn't list as part of a reply now counts in its cost

## [0.4.0] - 2026-12-17

Make it yours: simpler settings, more providers, and more ways to change how it looks.

### Added

- The open chat's name in the header. Click it to rename
- Your own logo in place of the ring
- Your own thinking words, with a live preview of each
- Switches for a floating sidebar, the start screen's background, glow and suggestions, the glow while
  thinking, and the orb below the last reply
- Gemini, OpenRouter, Groq, Mistral, DeepSeek, Ollama and LM Studio as ready-made providers
- Clear messages for a rejected key, an unknown model and a server that isn't running

### Changed

- The Providers page has one menu with logos and shows only the form of the provider you pick
- Shorter, clearer explanations across Settings

### Fixed

- Category arrows in the sidebar turn when a category is collapsed
- Services that repeat their usage with every piece of a reply are no longer counted several times

## [0.3.0] - 2026-12-17

### Added

- Desktop downloads for Windows, macOS and Linux, built and started once by GitHub Actions
- 38 more color palettes, 47 in total
- Custom theme: pick your own accent, background, panels, borders, text and links for both themes
- Attached images are saved with their chat, and images waiting in the message box survive a refresh

### Changed

- Images are sent in higher quality, and the model still sees the last 10 on a follow-up
- Settings have a side menu on big screens, and a list that opens pages on small ones. Each page has its own address
- Settings fields fade in an outline when focused, like the other text fields
- Themes, palettes and fonts each have their own stylesheet

### Fixed

- The desktop app keeps drafts and window preferences between launches, can be started from any folder,
  and has a right-click menu for text
- Text typed right after the app opens is no longer wiped by the saved draft
- Attachments above a message scroll instead of being cut off, with a fade on the side that has more
- A message bubble fits its own text, whatever is attached above it

## [0.2.0] - 2026-12-16

The 0.1 interface and server are replaced by the chat from the maintainer's own private app, adapted
to run locally for anyone.

### Added

- Images, PDF, Word, PowerPoint and text attachments, screenshots, drag and drop, and cards for long pastes
- A message queue, saved drafts, a stash for the current message (Ctrl+S), and temporary chats
- Highlighted code, math, diagrams, clickable questions, and an image viewer
- Assistant memory, recall of past chats, and web search for providers that have it
- An archive for single replies, starred and unread chats, and a My Chats page with filters
- Adapters for the OpenAI and xAI Responses APIs, next to Anthropic and OpenAI-compatible servers
- A monthly spending limit in USD with a reservation before each request, and an hourly message limit
- Settings pages for providers, assistant, usage, conversation, memory and themes
- A leak scan that fails CI when a key, personal email or home path is about to be published

### Changed

- API keys are stored per provider. `MARSH002_API_KEY` is replaced by `ANTHROPIC_API_KEY`,
  `OPENAI_API_KEY`, `XAI_API_KEY` and `MARSH002_COMPATIBLE_API_KEY`
- The HTTP API moved from `/api/v1` to `/api` and streams newline-delimited JSON
- Stopping a reply books an estimate of what it used

### Removed

- Chats, settings and keys from 0.1 are not migrated. The old data stays in the database file but is not shown
- The `@marsh002/providers` package; the adapters now live in the server

## [0.1.0] - 2026-12-16

First public release.

### Added

- Local-first chat server (Hono + SQLite via Drizzle) with streaming replies over Server-Sent Events
- Providers: Anthropic, OpenAI-compatible (OpenAI, Ollama, OpenRouter, xAI, Groq) and an offline `echo` provider
- Edit messages, regenerate replies and switch between versions (stored as a message tree)
- Conversation search across titles and message content
- Per-message and monthly token usage, cost estimates from user-entered prices, and a monthly token budget
- Settings for assistant name, system prompt, theme, accent color and request limits
- React 19 + Tailwind v4 web UI and an Electron desktop shell that embeds the same server
- Security defaults: localhost-only binding, Host/Origin checks, optional access token, security headers, server-side API key storage
- CI, Apache-2.0 license, contributing guide, security policy and code of conduct
