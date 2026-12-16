# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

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
