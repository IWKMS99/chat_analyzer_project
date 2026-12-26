# Explore a Telegram conversation

Choose **Open chat** to process a file in the current browser tab. To send a file to a server, you must separately choose it in **Server reports** and click **Upload to server**.

If you have not started the app yet, see [Getting started](getting-started.en.md).

## Get your export

1. Open the conversation in Telegram Desktop on your computer.
2. In the three-dot menu, choose **Export chat history**.
3. Choose a date range and **JSON**. You can skip downloading photos, videos and voice recordings. The app counts attachments from their metadata.
4. Wait for the export to finish and locate `result.json`. If you got an HTML file, export again using JSON.

Try the fictional **Demo** chat first, or open the [small JSON example](../examples/example_chat.json) from the repository to test importing a file.

## Open a chat on your device

Choose **Open chat** or drop your JSON on the local dashboard. On mobile, use the menu to navigate between sections. You can switch language and theme at any time.

- Local analysis accepts a single chat, a message array or an account export containing `chats.list`. Click the chat name at the top to switch conversations. Each chat has its own report.
- The chat picker shows how many records were skipped, including service events, duplicate IDs and entries without a usable date or content.
- The local limit is 128 MiB. The browser reads the entire JSON file into memory. If your device runs out of memory or the file contains too many distinct terms, export one chat over a shorter period.

**Close file** returns to the demo. Reloading the page or replacing the file also clears the current archive from the app. The original file and any downloaded reports stay on your device. The app remembers language and theme preferences.

## Follow a question back to the messages

| Question | Where to look |
| --- | --- |
| What happened on the busiest day? | In **Overview**, group the message history by day and select **Peak**. For long histories, narrow the date range first. |
| What do people talk about on Friday evenings? | In **Activity**, select a non-empty hour in the Friday row. On a phone, confirm the hour in the picker. You will see messages at that hour across Fridays in the selected period. |
| Who starts conversations most often? | In **Participants**, sort by **Starts**. Click a name to read their messages. On a phone, expand the row first. |
| Where did someone mention a phrase? | Press `/`, enter the phrase and press Enter. Search is case-insensitive. You can also choose a sender, message type and sort order. |
| Where did a word or emoji appear? | In **Words & media**, click a term or an emoji from the message text. That section also shows received reactions and the messages with the most reactions. |
| How did activity change? | Select at least two calendar days, open **Compare** and set **Second period begins**. The last column shows the second period minus the first. Use **Per day** for periods of different lengths. |

Filters combine and stay active across local views. Both dates are included. The 7, 30 and 90-day shortcuts count back from the last message in the chat. Remove an individual condition with its close button or use **Reset filters** to return to the entire chat.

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
