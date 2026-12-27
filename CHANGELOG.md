# Changelog

All notable changes to this project are documented in this file.

The format is based on Keep a Changelog,
and this project adheres to Semantic Versioning.

## [Unreleased]

## [0.2.1] - 2026-12-27

### Fixed

- Reject conflicting message authors without changing the stored library. Keep the latest edit by the same author and remember a chat ID assigned through an explicit merge.
- Match е and ё and include transcripts, symbols and links in local search. Upgrade the desktop text index on first unlock.
- Keep the previous browser report available after a failed import and separate incompatible exports opened together.

### Changed

- Show added, updated, unchanged and skipped messages separately. Label mobile export and show the number of messages alongside the peak date.
- Split the library, book, archive and workspace UI into smaller modules, type the desktop protocol and simplify the server chart registry.
- Check shared import fixtures, formatting, linting and module boundaries in CI.

## [0.2.0] - 2026-12-26

### Added

- Desktop apps with encrypted libraries, incremental imports, optional semantic search and timestamped local voice transcription.
- Multi-chat timelines and search, a calendar, phrase histories, two-person comparisons, animated reply maps, quizzes and awards.
- Stories, video, editable photo books and standalone HTML exports. Browser tests now cover Chromium, WebKit and Firefox.

- A standalone offline HTML build with a local Web Worker, Telegram account chat picker,
  message search, participant filters, period comparisons and a weekday-by-hour heatmap.
- PNG summaries without names or message text, filtered CSV and JSON exports, and print styles.
- Responsive Russian and English views, dark mode and a built-in synthetic group.
- Automated browser smoke checks, metric regression tests and optional load benchmarks.

### Changed

- Server analysis is now an explicit workspace with searchable history and server-side reports.
- Imported media can have empty captions. Sender identity, weighted reactions, time zones and reply timing
  are handled more accurately. See the [metric definitions](docs/architecture.en.md).
- Queued jobs recover after restart. Workers discard raw uploads on completion or failure and
  avoid recording parser details that can contain private chat text.

## [0.1.0] - 2026-03-04

Initial public release of Chat Analyzer.

Included in this release:

- FastAPI backend with upload, analysis lifecycle, and dashboard APIs.
- React/Vite web dashboard UI (charts, KPI cards, tabular views).
- Shared analyzer engine and generated API contracts in monorepo layout.
- Docker deployment options:
  - source-based development stack,
  - production stack with GHCR prebuilt images.
- OSS baseline files:
  - `LICENSE` (MIT),
  - `CONTRIBUTING.md`,
  - `SECURITY.md`,
  - `CODE_OF_CONDUCT.md`,
  - issue/PR templates.
- User/operator documentation and demo dataset (`examples/example_chat.json`).

Release image tags:

- `ghcr.io/<owner>/chat-analyzer-api:v0.1.0` and `latest`
- `ghcr.io/<owner>/chat-analyzer-web:v0.1.0` and `latest`
