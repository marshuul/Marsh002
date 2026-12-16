# Security Policy

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub's
**Security → Report a vulnerability** form on this repository. Do not open a public issue.
You can expect an acknowledgement within a few days. This is a small project maintained
by one person, so fixes are best-effort, but security reports are the top priority.

## Supported versions

Only the latest release receives security fixes.

## Security model

- **Local by default.** The server binds to `127.0.0.1`. It refuses to start on any other
  address unless `MARSH002_ACCESS_TOKEN` is set.
- **Browser attacks.** Requests with an unexpected `Host` header (DNS rebinding) or a
  cross-site `Origin` on state-changing methods are rejected. A restrictive Content
  Security Policy and other security headers are set on every response.
- **Secrets.** API keys are read from the environment or a `0600` file in the data
  directory, are never returned by the API, and are never sent to the browser.
  The desktop app additionally keeps its API token in memory only.
- **Rendering.** Model output is rendered as Markdown with raw HTML disabled.
- **Out of scope / known limits.** There is no multi-user authentication. Anyone who can
  reach the server with the access token (or any local process, when no token is set) has
  full access to chats and settings. Do not expose it to the internet without a reverse
  proxy that provides TLS.
