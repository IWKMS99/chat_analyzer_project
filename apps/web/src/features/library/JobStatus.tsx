import { X } from "lucide-react";
import { Dialog, useFormat } from "../../shared/ui";
import { feedback } from "./feedback";
import type { Session, Notice } from "./useLibrarySession";
import type { ImportSummary } from "./bridge";

function ImportNotice({ summary: s }: { summary: ImportSummary }) {
  const { num, L } = useFormat();
  return (
    <div className="import-summary">
      <strong>{L("Импорт завершён", "Import complete")}</strong>
      <div className="import-totals">
        <span>
          {L("Чатов", "Chats")} · {num(s.chats)}
        </span>
        <span>
          {L("Прочитано сообщений", "Messages read")} · {num(s.read)}
        </span>
      </div>
      <div className="import-changes">
        <span>
          {L("Добавлено сообщений", "Messages added")} · <b>{num(s.added)}</b>
        </span>
        <span>
          {L("Обновлено", "Updated")} · <b>{num(s.updated)}</b>
        </span>
        <span>
          {L("Без изменений", "Unchanged")} · <b>{num(s.unchanged)}</b>
        </span>
        <span>
          {L("Пропущено", "Skipped")} · <b>{num(s.skipped)}</b>
        </span>
      </div>
    </div>
  );
}

function Success({ notice }: { notice: Notice }) {
  const { L, num } = useFormat();
  if (notice.type === "import") return <ImportNotice summary={notice.summary} />;
  if (notice.type === "index")
    return (
      <span>
        {L("Проиндексировано сообщений", "Indexed messages")} · {num(notice.count)}
      </span>
    );
  return (
    <span>
      {L("Расшифровано", "Transcribed")} · {num(notice.count)}
      {notice.failed > 0 && " / " + L("Не удалось", "Failed") + " · " + num(notice.failed)}
    </span>
  );
}

export function JobStatus({ session }: { session: Session }) {
  const { L, num } = useFormat();
  const { busy, progress, error, notice, cancel, dismiss } = session;
  const phases: Record<string, string> = {
    reindex: L("Обновляем поисковый индекс", "Updating search index"),
    reading: L("Чтение JSON", "Reading JSON"),
    summary: L("Считаем статистику", "Calculating summary"),
    search: L("Ищем по смыслу", "Searching by meaning"),
    open: L("Открываем чат", "Opening chat"),
    model: L("Установка модели", "Installing model"),
    import: L("Импорт", "Importing"),
    merging: L("Обновление", "Updating"),
    speech: L("Распознавание", "Transcribing"),
    index: L("Подготовка поиска", "Indexing"),
  };
  const message = (progress && phases[progress.phase]) || L("Обработка…", "Working…");
  if (busy)
    return (
      <Dialog className="busy-pane" onClose={cancel} title={message}>
        <progress
          className="full-progress"
          aria-label={message}
          value={progress?.total ? Math.min(progress.done, progress.total) : undefined}
          max={progress?.total || 1}
        />
        {progress && (
          <small>
            {num(progress.done)}
            {progress.total ? " / " + num(progress.total) : ""}
          </small>
        )}
        <button className="btn" onClick={cancel}>
          {L("Отменить", "Cancel")}
        </button>
      </Dialog>
    );
  if (!error && !notice) return null;
  return (
    <div className={error ? "alert" : "vault-notice"} role={error ? "alert" : "status"}>
      {error ? <span>{feedback(error, L)}</span> : notice && <Success notice={notice} />}
      <button className="icon-button" aria-label={L("Закрыть", "Dismiss")} onClick={dismiss}>
        <X />
      </button>
    </div>
  );
}
