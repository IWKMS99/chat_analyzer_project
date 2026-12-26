# Chat Analyzer

Explore Telegram Desktop exports in your browser. Select a spike on the timeline to read that conversation, see who started it, or compare activity before and after a date.

[Руководство на русском](docs/user-guide.ru.md) · [Getting started](docs/getting-started.en.md) · [User guide](docs/user-guide.en.md) · [Architecture](docs/architecture.en.md)

![Chat Analyzer overview showing a fictional group, message timeline, participants and hourly activity](docs/assets/dashboard-overview.png)

## Start with the offline app

Open the portable HTML in a browser, choose **Open chat** and select `result.json`. You can try the built-in fictional conversation first. The app works in English and Russian, in light and dark mode.

For the latest build of this branch, download the **Chat-Analyzer-offline** artifact from a successful [CI run](https://github.com/IWKMS99/chat_analyzer_project/actions/workflows/ci.yml), extract the ZIP and open `index.html`. To build the same file locally, use Node 22.12+ and pnpm 10.30.3 from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm web:offline
```

The app is a single file at `apps/web/dist-offline/index.html`. Move or rename it freely. It includes the fonts, worker and demo, and runs with networking disabled.

### Use your own messages

1. In **Telegram Desktop**, open a chat and choose **Export chat history** in its menu.
2. Select **JSON**. You can skip downloading the media files.
3. Drop the JSON on the dashboard. A full account export with `chats.list` lets you switch conversations from the top bar.

Local mode reads up to **128 MiB** into memory. Large exports can require much more RAM than their size on disk. The app keeps the loaded chat in the tab until reload, replacement or closing the file. Language and theme preferences persist.

## Explore the chat

| Question | Where to look |
| --- | --- |
| What happened on the busiest day? | Select **Peak** or a point on the timeline. A single-day selection switches to hours. |
| When do people usually talk? | Open **Activity** and select a weekday and hour to read matching messages. |
| Who starts conversations and who replies? | Sort **Participants** by starts, replies or median reply time. The directed pairs show who replied to whom. |
| What changed after a particular date? | In **Compare**, split the selected range and check daily averages as well as totals. |
| Where did that phrase come up? | Press `/`, search for the phrase, narrow by author or media type, or select a frequent word. |
| What can I share? | Export a PNG without chat titles, names or message text. CSV, JSON and printouts can contain identifying data. |

<details>
<summary>Activity and participant views</summary>

![Activity by weekday and hour](docs/assets/charts.png)
![Participant statistics and direct reply pairs](docs/assets/tables.png)

</details>

## Self-hosted reports

For report history, time zone conversion, NLP and anomaly detection, build the web app and API together.

```sh
docker compose --project-directory . -f infra/docker-compose.yml up --build -d
```

Open [localhost:8080](http://localhost:8080), then choose **Server reports** to submit one chat. Local analysis remains the default. The [API documentation](http://localhost:8080/docs) is served through the same proxy. The production Compose file uses published images, which may predate this branch.

**Only expose the server to trusted users.** The API has a shared history. Anyone with access can view and delete reports. Server jobs use a temporary input file, remove the upload after processing and retain the report for seven days by default. Read the [retention and recovery notes](docs/operations.en.md#data-persistence) before deployment.

The two modes use different clock, session and reply rules. See [metric definitions](docs/architecture.en.md) before comparing their numbers.

## Development

- `pnpm web:dev` starts the local Vite app. The optional API runs on port 8000.
- `pnpm web:smoke` runs the web unit tests. See [Contributing](CONTRIBUTING.md) for the browser check and Python tests.
- `node apps/web/tests/load.bench.mjs --large` measures local parsing, filters and aggregation on 400,000 synthetic messages.
- `uv run pytest -qs apps/api/tests/bench_analyzer.py` measures the Python analyzer separately.

[Documentation](docs/README.md) · [Configuration](docs/configuration.en.md) · [Operations](docs/operations.en.md) · [Changes](CHANGELOG.md) · [Security](SECURITY.md) · [MIT license](LICENSE)
