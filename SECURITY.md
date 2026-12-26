# Security Policy

## Chat data

- Use fictional exports in bug reports and screenshots. Remove names, links, paths, audio and identifiers from logs.
- The offline HTML processes the selection in the browser. The desktop library uses SQLCipher. Its password does not protect the original export, media or saved reports. Keep backups private. Lock the library before leaving the device.
- The optional model downloader contacts Hugging Face. Search and speech inference run locally. Model installation from a folder is available.
- Review saved files before sharing. Default recap cards omit personal text and names, but dates and counts may still reveal patterns. Awards, books, subtitles, opt-in quotes, CSV, JSON and printed reports can identify participants.
- Server uploads are explicit. The self-hosted service has shared history. Restrict access and read the [retention notes](docs/operations.en.md#data-persistence).

## Reporting a Vulnerability

Please do **not** open public GitHub issues for security vulnerabilities.

Send a private report to: `alievsaid0909@yandex.ru`

Please include:

- affected component and version,
- reproduction steps or proof of concept,
- impact assessment,
- suggested mitigation (if available).

## Response SLA

- Initial response target: within 72 hours.
- Status updates are shared during triage and remediation.

## Disclosure

After fix deployment, responsible disclosure and coordinated public notes are encouraged.
