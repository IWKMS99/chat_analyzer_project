# Operations Guide (English)

## Deployment modes

- `docker-compose.yml`: development stack with local image build.
- `docker-compose.prod.yml`: production stack with prebuilt GHCR images.

To build the checked-out revision, run `docker compose --project-directory . -f infra/docker-compose.yml up --build`
from the repository root. This also works on Windows checkouts without Git symlink support.

## Run production stack

```bash
docker compose -f docker-compose.prod.yml up -d
```

Default image names:

- `ghcr.io/<owner>/chat-analyzer-api:latest`
- `ghcr.io/<owner>/chat-analyzer-web:latest`

Override tags in `.env`:

- `API_IMAGE=ghcr.io/<owner>/chat-analyzer-api:vX.Y.Z`
- `WEB_IMAGE=ghcr.io/<owner>/chat-analyzer-web:vX.Y.Z`

Web runtime variables:

- `VITE_API_BASE_URL` is applied at container startup to runtime config.
- `NGINX_CLIENT_MAX_BODY_SIZE` controls nginx upload limit in front of API.

## Data persistence

Browser analysis keeps the chat in memory and bypasses the server upload and storage pipeline.
Server analysis writes the source file to the `backend_data` volume while the job is queued or
running. The worker uses a temporary working copy and removes both copies when the analysis ends,
including after an analysis error. If the process crashes or removal fails, check the upload
directory and the system temporary directory. The periodic cleanup retries registered uploads
when the corresponding job expires.

SQLite job metadata and the generated dashboard remain on the volume until deletion or expiry.
`TASK_TTL_SECONDS` starts at job creation (default seven days) and `CLEANUP_INTERVAL_SECONDS`
controls how often expired jobs are swept (default ten minutes). Deleting a running job removes
its record and prevents the worker from leaving a dashboard behind. Its in-memory computation
and temporary copy may last until the worker returns.

Use a single API process per SQLite database. At startup it removes expired jobs, restores
unexpired queued jobs in creation order and marks interrupted jobs as failed. It also tries
to remove interrupted uploads. A missing upload fails its job. Upload that chat again to retry.
Worker errors expose the exception class and a short message without raw parser output.

Reports contain participant names, keywords and timestamps. The API shares the list of reports
across clients and has no per-user accounts. Restrict the server to trusted users. A backup
of the volume may include pending uploads and reports even after deletion from the live instance.

## Upgrade procedure

1. Update image tags in `.env` (or use new `latest`).
2. Pull and restart services:

```bash
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```

## Common issues

### API startup fails with `PermissionError: /app`

Cause: local run picked Docker-style paths from `.env`.

Fix:

- use `scripts/dev/run_api.sh`, or
- set local-safe values:

```bash
export SQLITE_PATH=backend_data/analyses.db
export STORAGE_BASE_DIR=backend_data
```

### Upload rejected with HTTP 413

Set both limits and restart services:

- API limit: `MAX_UPLOAD_BYTES`
- nginx front-proxy limit: `NGINX_CLIENT_MAX_BODY_SIZE`

The effective upload limit is the lower of these two values.

### API unreachable from web

Check:

- `VITE_API_BASE_URL`
- reverse-proxy path (`/api`)
- API health endpoint: `http://localhost:8080/api/healthz`

### Slow analysis

Run `uv run pytest -s apps/api/tests/bench_analyzer.py` to time the server pipeline on
20,000 and 100,000 synthetic messages. The timer excludes file generation, NLP model startup,
network transfers and rendering. The larger case crosses a chunk boundary and checks message,
participant, session and reaction totals. Compare runs on the same hardware with the same
language models installed.

Tune:

- `TASK_WORKERS`
- `CHAT_ANALYZER_NLP_WORKERS`

### GHCR pull denied

- verify package visibility or authenticate to GHCR,
- verify `API_IMAGE` / `WEB_IMAGE` values.

## Releases and versioning

Single monorepo SemVer is used.

- `MAJOR`: breaking API/schema/runtime compatibility.
- `MINOR`: backward-compatible features.
- `PATCH`: backward-compatible fixes and docs updates.

Each published GitHub Release produces:

- git tag `vX.Y.Z`,
- `ghcr.io/<owner>/chat-analyzer-api:vX.Y.Z` and `latest`,
- `ghcr.io/<owner>/chat-analyzer-web:vX.Y.Z` and `latest`.

Release flow:

1. CI passes.
2. `CHANGELOG.md` updated.
3. Tag `vX.Y.Z` pushed.
4. GitHub Release published.
5. `Release Images` workflow verified.

For stabilization, use pre-release tags (for example `v0.1.0-rc.1`) and mark release as pre-release.
