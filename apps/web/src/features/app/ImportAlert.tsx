import { X } from "lucide-react";
import { useI18n } from "../i18n/useI18n";
import type { Archive } from "../local/useArchive";
import { desktop, type Page } from "./hooks/useUrlState";
import type { WorkspaceDialog } from "./WorkspaceDialogs";
interface Props {
  archive: Archive;
  go: (page: Page) => void;
  show: (dialog: WorkspaceDialog) => void;
}
export function ImportAlert({ archive, go, show }: Props) {
  const { L } = useI18n();
  const { fatal, error } = archive;
  return (
    <>
      {error && (
        <div className="alert" role="alert">
          <span>
            {
              {
                too_large: desktop
                  ? L(
                      "Архив не помещается в быстрый отчёт. Импортируйте его в библиотеку и выберите период.",
                      "This archive is too large to open directly. Import it into the library and select a date range.",
                    )
                  : L(
                      "Файл больше 128 МиБ или в нём слишком много уникальных слов. Выберите меньший период в Telegram.",
                      "Over 128 MiB or too many unique terms. Export a shorter period in Telegram.",
                    ),
                author_conflict: L(
                  "У сообщений с одинаковым ID разные авторы. Файл не загружен. Проверьте исходную выгрузку.",
                  "Messages with the same ID have different authors. The file was not opened. Check the original export.",
                ),
                json: L(
                  "Не удалось прочитать JSON. Выберите result.json из экспорта Telegram.",
                  "Invalid JSON. Choose result.json from a Telegram export.",
                ),
                schema: L(
                  "В файле нет списка сообщений Telegram. Проверьте формат экспорта.",
                  "No Telegram message list found. Check the export format.",
                ),
                empty: L(
                  "Нет сообщений с датой и содержимым. Выберите другой чат.",
                  "No dated messages with content. Choose another chat.",
                ),
                read: L(
                  "Не удалось открыть файл. Выберите его заново.",
                  "Cannot read file. Please choose it again.",
                ),
                unexpected: L(
                  "Не удалось обработать файл. Обновите страницу и попробуйте меньший файл.",
                  "Processing failed. Reload the page and try a smaller file.",
                ),
              }[error]
            }
          </span>
          {fatal ? (
            <button className="btn" onClick={() => location.reload()}>
              {L("Обновить страницу", "Reload page")}
            </button>
          ) : (
            <>
              {desktop && error === "too_large" ? (
                <button
                  className="btn"
                  onClick={() => {
                    archive.setError(undefined);
                    go("library");
                  }}
                >
                  {L("В библиотеку", "Open library")}
                </button>
              ) : (
                <button className="btn" onClick={() => show("open")}>
                  {L("Другой файл", "Choose file")}
                </button>
              )}
              <button
                className="icon-button"
                aria-label={L("Закрыть", "Dismiss")}
                onClick={() => archive.setError(undefined)}
              >
                <X />
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
}
