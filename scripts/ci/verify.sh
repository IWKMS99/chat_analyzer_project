#!/usr/bin/env bash
set -euo pipefail

uv sync --frozen --dev
uv run ruff check .
uv run ruff format --check .
uv run pytest -q
corepack pnpm install --frozen-lockfile
corepack pnpm web:format:check
corepack pnpm web:lint
corepack pnpm --filter @chat-analyzer/web build
corepack pnpm --filter @chat-analyzer/web test:smoke
corepack pnpm --filter @chat-analyzer/web build:offline
