# Chat Analyzer

Explore a Telegram conversation, find where a running joke began and turn a year of messages into a book or a short video. Try the fictional demo before opening an export.

[Руководство на русском](docs/user-guide.ru.md) · [Getting started](docs/getting-started.en.md) · [User guide](docs/user-guide.en.md) · [Architecture](docs/architecture.en.md)

![Chat Analyzer overview showing a fictional group, message timeline, participants and hourly activity](docs/assets/dashboard-overview.png)

## Choose a version

[Latest release](https://github.com/IWKMS99/chat_analyzer_project/releases/latest) · [Windows portable](https://github.com/IWKMS99/chat_analyzer_project/releases/latest/download/Chat-Analyzer-Portable.zip) · [Windows installer](https://github.com/IWKMS99/chat_analyzer_project/releases/latest/download/Chat-Analyzer-Setup.exe) · [macOS arm64](https://github.com/IWKMS99/chat_analyzer_project/releases/latest/download/Chat-Analyzer-Mac-arm64.dmg) · [Linux x64](https://github.com/IWKMS99/chat_analyzer_project/releases/latest/download/Chat-Analyzer-Linux-x64.deb)

| Goal | Where to start |
| --- | --- |
| Explore a chat without installing anything | [Offline HTML](#start-with-the-offline-app) · Up to 128 MiB across files |
| Keep a large archive, transcribe voice notes or search by meaning | [Desktop library](docs/desktop.en.md) · [Инструкция на русском](docs/desktop.ru.md) · Windows x64, Apple Silicon and Ubuntu x64 |
| Run a shared report history with custom time zones and NLP | [Self-hosted reports](#self-hosted-reports) · Requires an explicit upload |

## Start with the offline app

Open the portable HTML in a browser, choose **Open chat** and select `result.json`. You can try the built-in fictional conversation first. The app works in English and Russian, in light and dark mode.

Download [Chat-Analyzer.html](https://github.com/IWKMS99/chat_analyzer_project/releases/latest/download/Chat-Analyzer.html) and open it directly. To build the same file locally, use Node 22.12+ and pnpm 10.30.3 from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm web:offline
```

The app is a single file at `apps/web/dist-offline/index.html`. Move or rename it freely. It includes the fonts, worker and demo, and runs with networking disabled.

### Use your own messages

1. In **Telegram Desktop**, open a chat and choose **Export chat history** in its menu.
2. Select **JSON**. You can skip downloading the media files.
3. Drop one or more JSON files on the dashboard. A full account export with `chats.list` lets you switch conversations from the top bar.

**Open chat** reads up to **128 MiB** into memory. Large exports can require much more RAM than their size on disk. The app keeps the loaded chat in the tab until reload, replacement or closing the file. Language and theme preferences persist.

## Explore the chat

| Question | Where to look |
| --- | --- |
| What happened on the busiest day? | Select **Peak** or a point on the timeline. A single-day selection switches to hours. |
| When do people usually talk? | Open **Activity** and select a weekday and hour to read matching messages. |
| Who starts conversations and who replies? | Sort **Participants** by starts, replies or median reply time. The directed pairs show who replied to whom. |
| What changed after a particular date? | In **Compare**, split the selected range and check daily averages as well as totals. |
| Where did that phrase come up? | Press `/`, search for the phrase, narrow by author or media type, or select a frequent word. |
| What can I share? | Export a PNG without chat titles, names or message text. CSV, JSON and printouts can contain identifying data. |

## Revisit the conversations

- **Memories** opens a calendar of firsts, long breaks and random days. Find the first use of a phrase, see who picked it up and save favorite lines in an illustrated book.
- **Participants** lets you select two people or follow the reply map month by month. Click through to the source messages.
- **Recap** turns the selected year into stories, cards, awards and a video where supported. Review quotes and names before sharing.
- **Quiz** builds questions from the chat. Review the deck and take turns on the same device.
- **All chats** compares conversations, traces contact activity and searches across files. For larger imports, use the [encrypted library](docs/desktop.en.md). Optional speech and search models run locally.

<details>
<summary>Calendar, reply map and recap</summary>

![Calendar and milestones](docs/assets/calendar.png)
![Connections from explicit replies](docs/assets/reply-map.png)
![Story preview and export](docs/assets/recap.png)

</details>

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

[Build and test the desktop app](docs/build-desktop.en.md) · [Desktop artifacts](https://github.com/IWKMS99/chat_analyzer_project/actions/workflows/desktop.yml)

- `pnpm web:dev` starts the local Vite app. The optional API runs on port 8000.
- `pnpm web:smoke` runs the web unit tests. See [Contributing](CONTRIBUTING.md) for the browser check and Python tests.
- `node apps/web/tests/load.bench.mjs --large` measures local parsing, filters and aggregation on 400,000 synthetic messages.
- `uv run pytest -qs apps/api/tests/bench_analyzer.py` measures the Python analyzer separately.

[Documentation](docs/README.md) · [Configuration](docs/configuration.en.md) · [Operations](docs/operations.en.md) · [Changes](CHANGELOG.md) · [Security](SECURITY.md) · [MIT license](LICENSE)
