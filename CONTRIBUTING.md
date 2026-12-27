# Contributing

Thanks for contributing to Chat Analyzer.

## Before you start

- Read architecture notes: [docs/architecture.en.md](docs/architecture.en.md)
- Read operational/release notes: [docs/operations.en.md](docs/operations.en.md)
- Check open issues and avoid duplicated work.

## Local setup

Prerequisites:

- Python 3.11+
- `uv` (or `.venv/bin/uv`)
- Node.js 22.12+
- `pnpm` via Corepack

Install dependencies:

```bash
uv sync
corepack pnpm install
```

## Development flow

1. Create a focused branch.
2. Implement changes with tests.
3. Run local checks.
4. Open PR with summary and risks.

## Local checks

```bash
scripts/ci/verify.sh
```

Manual equivalent:

```bash
.venv/bin/ruff check .
.venv/bin/ruff format --check .
.venv/bin/pytest -q
corepack pnpm web:lint
corepack pnpm web:format:check
corepack pnpm --filter @chat-analyzer/web build
corepack pnpm --filter @chat-analyzer/web test:smoke
corepack pnpm --filter @chat-analyzer/web build:offline
```

To exercise the compiled file in a real browser, run `node apps/web/tests/browser-smoke.mjs`.
Set `CHROME_CHANNEL=chrome` to use installed Chrome, or run
`corepack pnpm --filter @chat-analyzer/web exec playwright-core install chromium --only-shell`
first. The test loads the local HTML in an offline context and checks imports, error recovery,
PNG download, mobile navigation and the absence of outgoing HTTP requests.

Run `node apps/web/tests/studio-smoke.mjs` for the calendar, relationships, stories, books, games and multi-chat views. For Firefox and WebKit install the engines with `node apps/web/node_modules/playwright-core/cli.js install --with-deps firefox webkit`. Run both browser scripts with `TEST_BROWSER=firefox` and then `TEST_BROWSER=webkit`, leaving `CHROME_CHANNEL` unset. See [desktop tests](docs/build-desktop.en.md) for the native engine.

## API contracts

If backend schema changed:

```bash
corepack pnpm --filter @chat-analyzer/api-contracts run generate
```

Commit generated files from `packages/api-contracts` in the same PR.

## Pull request expectations

- Keep PR scope tight.
- Include tests for behavior changes.
- Update docs for user/operator/developer flow changes.
- Ensure CI is green before requesting review.
- Update screenshots in `docs/assets/` if UI changed significantly.

## Security

Do not disclose vulnerabilities in public issues.
Use [SECURITY.md](SECURITY.md).
