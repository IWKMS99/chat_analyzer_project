# Chat Analyzer for desktop

**Open chat** starts a temporary report from one or more JSON files. Use **Library** to keep a searchable collection on this computer, merge later exports, transcribe recordings or explore files too large to open directly.

## Get the application

Download an artifact from a successful [Desktop build](https://github.com/IWKMS99/chat_analyzer_project/actions/workflows/desktop.yml) on the relevant branch. Sign in to GitHub if required and extract the ZIP.

| Platform | Package |
| --- | --- |
| Windows x64 | Per-user EXE installer, requires a WebView2 runtime |
| Apple Silicon, macOS 14 or newer | DMG containing Chat Analyzer |
| Linux x64 | DEB built on Ubuntu 24.04 with WebKitGTK 4.1 |

These preview packages do not have a publisher certificate or Apple notarization. If your system blocks one, use the [standalone HTML](getting-started.en.md) or [build from source](build-desktop.en.md).

For a portable Windows copy, unzip the complete folder in a writable location. Leave `engine` and `portable.txt` next to `chat-analyzer.exe`. The portable copy stores its library and models in a sibling `data` folder. Exclude that folder when sharing the application.

## Start a collection

1. Export a chat or an account from Telegram Desktop as JSON. Include photos and voice notes if you plan to use them. Check Telegram's export size limit for attachments.
2. Open **Library**. Set a password of at least 10 characters. Keep a copy in a safe place. A forgotten password cannot be recovered.
3. Choose `result.json`. Keep the media folders in the export directory. The library stores references to the files and needs the originals to display or play them.
4. Click a chat name for its summary or **Open** for a detailed report. Select several chats to analyze together. With no selection, **Summary** covers all stored conversations.
5. Large files are imported incrementally. Search and summaries work across the database. For interactive reports, pick a month on the chart or enter dates. Selected messages must fit within 128 MiB of JSON.

Import a later export to merge updates by chat and message ID. Messages missing from the newer file remain in the library. Check the result if the input lacks stable identifiers. **Merge export** on a chat summary lets you choose the destination explicitly. For a separate account, lock the current library and choose **New library**. Each library has its own password, messages and index. Model files are shared.

## Find a conversation

Text search is available immediately. Go to **Search**, type a few words and narrow the results by chat, author, dates or message type. Click a result to read nearby messages.

If you remember the topic but not the wording, install Multilingual E5 under **Models**. Turn on **Semantic search** and update the index. Ask a question like “Where did we agree to have dinner?” Results are ranked excerpts from your archive. Check the author, date and surrounding text. Indexing uses the CPU. You can start with one chat. Update the index after imports, edits and new transcripts.

## Listen and transcribe

Install either Whisper model. Open **Voice notes**, choose a conversation and spoken language, then transcribe one recording or process new recordings together. Select a line in the transcript to seek in the player. Save TXT for plain text or SRT for timed subtitles.

Verify names, addresses and numbers against the audio. Topics and excerpts use the transcript. If you only see a duration, check that Telegram actually exported the audio. After moving the media directory, import its JSON again. Reopen a detailed report from the library to include new transcripts.

## Optional models

| Task | Pack | Approximate download |
| --- | --- | ---: |
| Search by meaning | [Multilingual E5 Small, ONNX](https://huggingface.co/Xenova/multilingual-e5-small) | 130 MiB |
| Fast transcription | [Whisper Tiny](https://huggingface.co/Systran/faster-whisper-tiny) | 75 MiB |
| Higher accuracy transcription | [Whisper Small](https://huggingface.co/Systran/faster-whisper-small) | 464 MiB |

**Download** requests the selected files from Hugging Face. Messages, search queries and audio are processed on the computer. You can also use **From folder**. Put the files listed in the [manifest](../apps/desktop/backend/models.json) in a flat folder per model, for example `model_quantized.onnx` next to `tokenizer.json`. File sizes and SHA-256 digests are verified. Once installed, the models work offline.

## Backups and privacy

The application identifier is `app.iwkms99.chatanalyzer`. The installed app uses a directory with that name under `%LOCALAPPDATA%` on Windows, `~/Library/Application Support/` on macOS, or the local data directory, typically `~/.local/share/`, on Linux. A portable Windows copy uses its own `data` folder.

- Messages, transcripts, attachment paths and the search index live in SQLCipher databases named `library.db`, `library-2.db` and so on.
- The library password does **not** cover the original exports, media files, downloaded books, videos, subtitles or reports.
- Use the lock before stepping away. The library also locks after 15 minutes of inactivity. Closing a detailed report leaves the current library open.
- Close the app before backing up the data directory and original Telegram exports, including media. Check your backup before removing originals. Removing a chat from the library leaves the source files, exported reports and backup copies alone.

[User guide](user-guide.en.md) · [Building and testing](build-desktop.en.md)
