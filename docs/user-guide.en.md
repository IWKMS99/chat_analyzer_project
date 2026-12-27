# Explore a Telegram conversation

Choose **Open chat** to process a file in the current browser tab. To send a file to a server, you must separately choose it in **Server reports** and click **Upload to server**.

If you have not started the app yet, see [Getting started](getting-started.en.md).

For incremental updates, multi-gigabyte exports, semantic search or automated voice transcription, start with the [desktop library](desktop.en.md).

## Get your export

1. Open the conversation in Telegram Desktop on your computer.
2. In the three-dot menu, choose **Export chat history**.
3. Choose a date range and **JSON**. You can skip downloading photos, videos and voice recordings. The app counts attachments from their metadata.
4. Wait for the export to finish and locate `result.json`. If you got an HTML file, export again using JSON.

Try the fictional **Demo** chat first, or open the [small JSON example](../examples/example_chat.json) from the repository to test importing a file.

## Open a chat on your device

Choose **Open chat** or drop your JSON on the local dashboard. On mobile, use the menu to navigate between sections. You can switch language and theme at any time.

- Local analysis accepts a single chat, a message array or an account export containing `chats.list`. Click the chat name at the top to switch conversations. Select several JSON files at once to explore them in **All chats**.
- The chat picker shows how many records were skipped, including service events, duplicate IDs and entries without a usable date or content.
- The combined limit for **Open chat** is 128 MiB. Parsing requires additional memory. For larger datasets, import into the [desktop library](desktop.en.md) and choose a date range or export a shorter period.

**Close file** returns to the demo. Reloading the page or replacing the file also clears the current archive from the app. The original file and any downloaded reports stay on your device. The app remembers language and theme preferences.

For a repeated message ID in the same chat, the latest version by the same author wins. Conflicting authors in separate files keep those conversations separate. A conflict within one file stops the import and leaves your previous report available.

Local text search includes links and transcripts and treats е and ё alike.

## Follow a question back to the messages

| Question | Where to look |
| --- | --- |
| What happened on the busiest day? | In **Overview**, group the message history by day and select **Peak**. For long histories, narrow the date range first. |
| What do people talk about on Friday evenings? | In **Activity**, select a non-empty hour in the Friday row. On a phone, confirm the hour in the picker. You will see messages at that hour across Fridays in the selected period. |
| Who starts conversations most often? | In **Participants**, sort by **Starts**. Click a name to read their messages. On a phone, expand the row first. |
| Where did someone mention a phrase? | Press `/`, enter the phrase and press Enter. Search is case-insensitive. You can also choose a sender, message type and sort order. |
| Where did a word or emoji appear? | In **Words & media**, click a term or an emoji from the message text. That section also shows received reactions and the messages with the most reactions. |
| How did activity change? | Select at least two calendar days, open **Compare** and set **Second period begins**. The last column shows the second period minus the first. Use **Per day** for periods of different lengths. |

Overview, ranking, conversation and word statistics share filters. Other views have their own controls. Both dates are included. The 7, 30 and 90-day shortcuts count back from the last message in the chat. Remove an individual condition with its close button or use **Reset filters** to return to the entire chat.

## Find a moment

- **Participants → Two people** compares two authors, even in a group. Explore conversation starts, explicit replies, questions, greetings and voice duration. In a group, these figures describe how the two authors participated in the shared chat.
- **Participants → Reply map** draws arrows from the author of a reply to the author of the original. Select a participant, move through the months or click a row to see the first reply. Merely posting consecutive messages creates no link.
- **Memories → Calendar** shows the first message, photo and voice note, the first uninterrupted week, and the return after the longest break. Use **Surprise me** or open a date. Bookmark a message to add it to your book.
- **Memories → Phrases** tracks expressions, their earliest surviving use and who picked them up. Look for words used by one author, sudden spikes, phrases that faded or returned, or type a nickname. The first occurrence in a partial export may be later than the actual first use.

## Make a book or a recap

In **Memories → Book**, enter a title and dedication, pick a color and open a chapter to review its quotes. Bookmark your own selections. Include up to 18 photos from disk or from a linked export folder. Preview each page before saving. PDF preserves the print layout. The standalone HTML edition has selectable text and adjusts for a phone.

Drafts and bookmarks stay in memory while the archive is open. Download the finished book before closing, locking or replacing the archive. It may include names, quotations and photographs.

In **Recap → Stories**, select one year or all time. Use the arrows or swipe to move between cards. By default, the slides only show the period and metrics. Names, words and quotes are optional. **Awards** contains the recipients' names. Awards can be tied and some are omitted when the sample is too small.

Save a PNG, a ZIP of cards, or an interactive HTML album. Video recording is available as MP4 or WebM in browsers with a supported encoder. Keep the window visible until recording finishes. Review the exported file before sharing it.

## Host a quiz

In **Games**, set the number of players, question count and time limit. Try the mixed deck or pick one of the eight modes. Guess an author, ending, date, next line, reaction, vocabulary or first use of a word, or distinguish real lines from altered ones.

Exclude authors and words before playing with friends. The default filter removes many links, contact details and long numbers but cannot recognize all personal information. Use **Review questions** before sharing the screen. Pass the device between turns. Short or repetitive chats may yield fewer questions than requested.

## Search several chats

1. Load several files or a full account export. In **All chats**, check the profile used to calculate your contacts. Move through the months and compare conversations. **Resumed** shows gaps of 30 days or more in direct chats.
2. In **Search chats**, ask “Where did we meet in October?” or “Find a link to a poster”. Local matching uses terms, related expressions, dates and link references. Use **Exact phrase** for literal matching. Filter by chat, sender, message type or dates.
3. Select a result to read the surrounding conversation. For retrieval by meaning, use the [desktop library](desktop.en.md).
4. **Messages → Voice notes** searches existing transcripts. Choose the export folder with the original audio files to play them. The desktop library can create new transcripts and export timed subtitles.

## Understand the numbers

- An **active day** has at least one matching message. **Longest streak** counts consecutive active days. The daily average in Compare includes days without messages.
- A **conversation start** is the first message or a message after at least an hour of silence. The app identifies starts before applying filters.
- **Direct replies** count explicit reply references. Median reply time requires both messages in the chat and two different senders. Filters apply to the reply, so the original may fall outside the selected period. A dash means there were no qualifying pairs.
- **Reactions** go to the author of the message that received them. Emoji inside message text are counted separately. The word ranking shows up to 100 terms of 3–64 characters, excluding links and common stop words.
- **Time** comes from `date`. If there is no offset, the clock stays as written in the export. Explicit offsets and Unix-only timestamps use UTC.

## Save the results

Click **Export**. Summaries and tables use the current filters. Check the file contents before sharing.

| Format | What it includes |
| --- | --- |
| **PNG** | The period, message count, word count, reactions, hourly activity and longest streak. The image omits the chat title, names, IDs, search phrase and message text. Preview it before downloading. |
| **Active days CSV** | Dates with matching messages and the count for each day. |
| **Participants CSV** | Names and per-author statistics. Reply times are in seconds. |
| **JSON** | Metrics without message bodies. Names, IDs, frequent words and search filters, including any search phrase, are present. Keep the original `result.json` for future analysis. |
| **Print current view** | The visible section, which may contain the title, names and messages. Choose Save as PDF in the browser's print dialog for a PDF copy. |

## Use a server

Choose **Server reports** in the web app with a connected API for report history, time zone selection, language analysis and activity outliers. The standalone HTML build has no server workspace.

**Anyone with API access can read and delete reports.** Check the server address shown on the form before uploading a chat.

1. Under **New report**, choose a single chat JSON file and a time zone. Use local mode for full account exports.
2. Click **Upload to server**. Wait for the result or return to history. The search box matches IDs, dates and statuses across the latest 200 reports.
3. Choose a section in the completed report. Click a column header to sort. **CSV** downloads all rows matching the table search. **Report JSON** downloads the full server report.
4. To delete a report before expiry, choose **All reports** and click the trash icon beside the entry.

The default API upload limit is 100 MiB. The proxy imposes a separate limit on the whole request. For HTTP 413, try a shorter date range or check [both limits](configuration.en.md).

The worker removes the uploaded source file after analysis, including on failure. Reports expire seven days after job creation by default. The cleanup runs every ten minutes. See [storage and recovery](operations.en.md#data-persistence) for exceptions.

The two modes can give different results. The server prioritizes `date_unixtime` and applies the selected time zone. Its conversation section starts a new session after a gap of more than 30 minutes. Without an explicit reply reference, it can count a speaker change within four hours as a reply. Its sentiment estimate uses a word list and can miss irony. See [server calculations](architecture.en.md#interpreting-server-results).
