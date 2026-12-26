# Getting started

[Download the standalone HTML](https://github.com/IWKMS99/chat_analyzer_project/releases/latest/download/Chat-Analyzer.html) · [Desktop releases](https://github.com/IWKMS99/chat_analyzer_project/releases/latest)

**Already have a standalone Chat Analyzer HTML file?** Open it in a browser. The first chat is fictional and marked **Demo**. Click **Open chat** and choose `result.json` from Telegram Desktop. The [user guide](user-guide.en.md) explains how to export your chat and read the results.

For a persistent library, incremental imports, voice transcription and semantic search, see the [desktop guide](desktop.en.md). Native builds are available for Windows x64, Apple Silicon Macs and Linux x64.

Run the commands below from the repository root. Use Node.js 22.12 or newer and pnpm 10.30.3 for the web build.

## Build a single offline file

```sh
pnpm install --frozen-lockfile
pnpm web:offline
```

Open `apps/web/dist-offline/index.html`. You can rename it or copy it to another computer. Downloading dependencies for the first time needs internet access. The built file works without a network connection, Python or Docker. It includes only local analysis.

## Run the development app

```sh
pnpm install --frozen-lockfile
pnpm web:dev
```

Open the URL printed by Vite, usually [localhost:5173](http://localhost:5173). You can already open an export, search messages and download reports.

### Enable server reports

Keep Vite running. In another terminal at the repository root, set the Python and database paths. The API instructions use uv and Python 3.11. These environment variables override any Docker paths in `.env` for this terminal.

**Windows PowerShell**

```powershell
$env:PYTHONPATH = "apps/api/src;packages/analyzer-core/src"
$env:SQLITE_PATH = "backend_data/analyses.db"
$env:STORAGE_BASE_DIR = "backend_data"
```

**Linux and macOS**

```sh
export PYTHONPATH="apps/api/src:packages/analyzer-core/src"
export SQLITE_PATH="backend_data/analyses.db"
export STORAGE_BASE_DIR="backend_data"
```

Then run these commands in the same terminal on any of the three platforms.

```sh
uv sync --frozen --python 3.11
uv run alembic -c apps/api/alembic.ini upgrade head
uv run uvicorn chat_analyzer_api.main:app --host 127.0.0.1 --port 8000 --reload
```

Check [API health](http://127.0.0.1:8000/api/healthz) and open **Server reports** in the Vite app. If spaCy models are missing, the server falls back to tokenization without lemmatization.

## Self-host with Docker Compose

Server reports are shared. Anyone with API access can read and delete them. Restrict access to port 8080 before submitting private chats.

The root Compose files may be symlinks. Some Windows Git configurations check them out as plain text. These commands use the files under `infra` directly.

### Build the version in your working tree

```sh
docker compose --project-directory . -f infra/docker-compose.yml up --build -d
```

### Use prebuilt images from GitHub Container Registry

```sh
docker compose --project-directory . -f infra/docker-compose.prod.yml pull
docker compose --project-directory . -f infra/docker-compose.prod.yml up -d
```

The production images are built from published GitHub releases. The `latest` tag may lag behind your branch.

Open [Chat Analyzer](http://localhost:8080) or the [API reference](http://localhost:8080/docs). To stop the containers and keep the data volume, replace `up --build -d` or `up -d` in the startup command with `down`.

[User guide](user-guide.en.md) · [Configuration and limits](configuration.en.md) · [Operations](operations.en.md)
