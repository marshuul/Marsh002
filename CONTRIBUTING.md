# Contributing

Thanks for helping! This is a small, focused project, so small focused changes are best.

## Setup

```bash
pnpm install
pnpm check   # lint + typecheck + test + build, same as CI
```

Node.js 22+ and pnpm are required.

## Workflow

1. Open an issue first for anything larger than a small fix, so we can agree on the approach.
2. Branch from `main`, keep the change focused, and add or update tests.
3. Run `pnpm check` and make sure it passes.
4. Open a pull request and fill in the template.

## Conventions

- TypeScript strict, no `any`. Shared types and Zod schemas live in `packages/core`.
- Every API input is validated with a Zod schema. Never return secrets from the API.
- Providers implement `ProviderAdapter` and ship with tests that mock `fetch`.
- Formatting and linting are handled by [Biome](https://biomejs.dev): `pnpm lint:fix`.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org) (`feat:`, `fix:`, `docs:`…).

## Licensing

By contributing you agree that your contribution is licensed under the Apache License 2.0
(see Section 5 of [LICENSE](LICENSE)). Please only submit code you have the right to contribute.

## Security issues

Do not open public issues for vulnerabilities. See [SECURITY.md](SECURITY.md).
