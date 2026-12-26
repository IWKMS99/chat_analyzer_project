# Architecture

## Components

- `apps/api`: FastAPI service for uploads, analysis lifecycle, and dashboard delivery.
- `apps/web`: React + Vite client for analysis management and dashboard rendering.
- `packages/analyzer-core`: shared Python analysis engine.
- `packages/api-contracts`: generated TypeScript client/types from backend OpenAPI.

## Browser analysis

The local workspace in `apps/web/src/features/local` runs in a Web Worker. It reads the selected
file, recognizes a single chat, a message array or an account export under `chats.list`, and
keeps the parsed conversations in memory. Search pages and reports share the same filters. Only
the requested results are copied to the page. This path does not send the export to the API.

The local report uses the wall clock written in a date without an offset. It converts explicit
offsets to UTC and uses Unix seconds as a fallback. Its reply timing uses explicit Telegram
replies to another person when the target is present. The keyword list uses local tokenization.

## Server analysis

1. The user explicitly selects server analysis and submits one chat or a message array.
2. FastAPI validates the upload, creates a SQLite job and queues it for the Python worker.
3. `ijson` streams messages in chunks of 50,000. Aggregators keep counters and cross-chunk
   state. The expected input order is chronological. Some statistics sort within a chunk.
4. The server stores the dashboard JSON and job metadata. The worker removes the raw upload
   after a successful or failed run. See [retention and recovery](operations.en.md#data-persistence).
5. The client polls job status and requests the finished dashboard by ID.

### Interpreting server results

- The server prioritizes `date_unixtime` in seconds. It honors ISO offsets and interprets a
  timestamp without an offset in the selected timezone. It then groups all times in that zone.
- Sender IDs keep a participant's first label across chunks. Distinct IDs with identical names
  receive separate labels. Where no ID exists, the sender name is the fallback identity.
- Activity includes media without captions. Message lengths, question ratios and NLP exclude
  empty text and deleted messages. Forwarded text is excluded from NLP by default.
- `message_media_ds` counts messages by attachment type. `social_reactions_ds` totals reaction
  counts by symbol, with separate categories for paid and custom reactions without a symbol.
  `social_reactions_received_ds` attributes those counts to the message author.
- Dialog statistics match replies against the last 10,000 message IDs. A missing explicit
  target does not create an inferred reply. Messages without an explicit target may count as
  replies after a speaker change within four hours. Median reply times appear in minutes
  and retain second-level precision. The separate temporal average uses consecutive speaker
  changes within one hour. Session boundaries use gaps over 30 minutes. At most 20,000 sessions
  are retained in a reservoir sample.
- NLP uses spaCy language models if installed, with a blank tokenizer for each missing language.
  Sentiment is a small Russian/English word-list heuristic. It cannot reliably infer intent.

## Compatibility

- OpenAPI is the backend contract source.
- TS contracts are generated from that OpenAPI.
- Repository uses single SemVer release line (`vX.Y.Z`).
