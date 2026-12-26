import { useState } from "react";
import { RefreshCw, Search, Trash2 } from "lucide-react";
import type { AnalysisListItem } from "@chat-analyzer/api-contracts";
import { useI18n } from "../../i18n/useI18n";
import { Pager } from "../../dashboard/components/Pager";
import { HISTORY_LIMIT } from "../hooks/useAnalysesScreen";

interface Props {
  items: AnalysisListItem[];
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  deletingId?: string;
  busy: boolean;
  onRefresh: () => void;
  refreshing: boolean;
  loading: boolean;
  failed: boolean;
}

const PAGE_SIZE = 6;

export function AnalysesToolbar(props: Props) {
  const { items, busy, deletingId, onSelect, onDelete, onRefresh, loading, refreshing, failed } = props;
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [filter, setFilter] = useState("");
  const [current, setCurrent] = useState(0);
  const labels: Record<string, string> = {
    queued: ru ? "В очереди" : "Queued",
    running: ru ? "В работе" : "Running",
    done: ru ? "Готов" : "Ready",
    failed: ru ? "Ошибка" : "Failed",
  };
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const records = items
    .map(({ analysis_id: id, created_at, status, progress_pct }) => ({
      id,
      status,
      date: dates.format(new Date(created_at)),
      label: (labels[status] || status) + (status === "running" ? " " + progress_pct + "%" : ""),
    }))
    .filter((row) =>
      [row.id, row.date, row.label].some((value) =>
        value.toLowerCase().includes(filter.trim().toLowerCase()),
      ),
    );
  const page = Math.max(0, Math.min(current, Math.ceil(records.length / PAGE_SIZE) - 1));

  function confirmDelete(id: string) {
    const report = "#" + id.slice(0, 8);
    const prompt = ru
      ? `Удалить отчёт ${report} и файл чата с сервера? Восстановить их не получится.`
      : `Delete report ${report} and its chat file from the server? This cannot be undone.`;
    if (window.confirm(prompt)) onDelete(id);
  }

  return (
    <section className="srv-box srv-history">
      <div className="srv-row">
        <h2>{ru ? "История отчётов" : "Report history"}</h2>
        <button
          className="srv-btn srv-icon"
          type="button"
          disabled={refreshing}
          onClick={onRefresh}
          aria-label={ru ? "Обновить историю" : "Refresh history"}
        >
          <RefreshCw size={16} />
        </button>
      </div>
      {loading && (
        <p role="status" className="srv-note">
          {ru ? "Загружаем историю…" : "Loading history…"}
        </p>
      )}
      {failed && (
        <p role="alert" className="srv-error">
          {ru
            ? "Не удалось загрузить историю. Проверьте, запущен ли API, и обновите список."
            : "History unavailable. Check the API connection and refresh the list."}
        </p>
      )}
      {!loading && !failed && !items.length && (
        <p className="srv-note">
          {ru
            ? "Здесь появятся отчёты по чатам, которые вы отправите на сервер."
            : "Reports for chats uploaded to the server will appear here."}
        </p>
      )}
      {items.length > 0 && (
        <>
          <label className="srv-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              placeholder={ru ? "Номер, дата или статус" : "ID, date or status"}
              aria-label={ru ? "Поиск по истории" : "Search history"}
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value);
                setCurrent(0);
              }}
            />
          </label>
          {items.length === HISTORY_LIMIT && (
            <small>{ru ? `Последние ${HISTORY_LIMIT} отчётов` : `Last ${HISTORY_LIMIT} reports`}</small>
          )}
          {!records.length && (
            <p className="srv-note" role="status">
              {ru ? "Ничего не найдено" : "No matches"}
            </p>
          )}
          <ul>
            {records.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(({ id, status, date, label }) => (
              <li className="srv-row" key={id}>
                <button
                  type="button"
                  className="srv-entry"
                  title={id}
                  disabled={busy || !!deletingId}
                  onClick={() => onSelect(id)}
                >
                  <span>
                    #{id.slice(0, 8)}
                    <small>{date}</small>
                  </span>
                  <span className="srv-status" data-state={status}>
                    {label}
                  </span>
                </button>
                <button
                  type="button"
                  className="srv-btn srv-icon srv-delete"
                  disabled={!!deletingId || busy}
                  aria-label={(ru ? "Удалить отчёт " : "Delete report ") + id.slice(0, 8)}
                  onClick={() => confirmDelete(id)}
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
          <Pager page={page} total={records.length} size={PAGE_SIZE} onChange={setCurrent} />
        </>
      )}
    </section>
  );
}
