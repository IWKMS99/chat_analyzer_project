import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { DashboardResponse } from "@chat-analyzer/api-contracts";
import { useI18n } from "../../i18n/useI18n";
import { datasets } from "../lib/transformers";
import { dateLabel, display, title } from "../lib/formatters";
import { DatasetChart } from "./DatasetChart";
import { DatasetTable } from "./DatasetTable";

function ReportNote({ id }: { id: string }) {
  const { L } = useI18n();
  const notes: Record<string, string> = {
    dialog_sessions_ds: L(
      "После паузы дольше 30 минут начинается новый разговор. Сервер хранит выборку до 20 000 разговоров.",
      "A gap over 30 minutes starts a new conversation. The server samples up to 20,000 conversations.",
    ),
    dialog_reply_edges_ds: L(
      "Если ссылки на сообщение нет, сервер считает ответом смену автора в течение четырёх часов.",
      "When no linked message is available, a new author within four hours counts as a reply.",
    ),
    temporal_response_df_ds: L(
      "Учитываются смены автора в течение часа. Ноль означает ответ быстрее чем за минуту.",
      "Includes author changes within an hour. Zero means the reply took less than a minute.",
    ),
    temporal_interval_df_ds: L(
      "Учитываются паузы до часа, в том числе между сообщениями одного автора.",
      "Includes gaps of up to an hour, even between messages by the same author.",
    ),
    nlp_keywords_ds: L(
      "До 200 частых слов без пересланных сообщений.",
      "Up to 200 frequent words, excluding forwards.",
    ),
    message_question_ratio_ds: L(
      "Доля текстовых сообщений со знаком вопроса.",
      "Share of text messages containing a question mark.",
    ),
    anomaly_daily_ds: L(
      "Для сравнения берутся дни, когда в чат писали.",
      "The baseline includes only days with messages.",
    ),
  };
  const text = id.startsWith("nlp_sentiment_")
    ? L(
        "Оценка тона приблизительная. Модель может пропустить иронию и контекст.",
        "Sentiment is an estimate and can miss context or irony.",
      )
    : notes[id];
  return text ? <p className="srv-note">{text}</p> : null;
}

export function ReactDashboard({ dashboard }: { dashboard: DashboardResponse }) {
  const { locale, L } = useI18n();
  const { summary, metadata } = dashboard;
  const [index, setIndex] = useState(0);
  const all = useMemo(() => datasets(dashboard), [dashboard]);
  const groups = Array.from(new Set(all.map((dataset) => dataset.group)));
  const selected = all[index];
  const warnings = Array.isArray(metadata.warnings) ? Array.from(new Set(metadata.warnings.map(String))) : [];
  const timezone = typeof summary.timezone === "string" ? summary.timezone : undefined;
  const metrics = dashboard.widgets.filter(
    (widget) => widget.type === "kpi" && widget.tab_id === selected?.group,
  );
  return (
    <>
      <section className="srv-box">
        <dl className="srv-summary">
          <div>
            <dt>{L("Сообщений", "Messages")}</dt>
            <dd>{display(summary.total_messages, "", locale)}</dd>
          </div>
          <div>
            <dt>{L("Участников", "Participants")}</dt>
            <dd>{display(summary.participants, "", locale)}</dd>
          </div>
          <div>
            <dt>{L("Первое сообщение", "First message")}</dt>
            <dd>{dateLabel(summary.start, locale, timezone)}</dd>
          </div>
          <div>
            <dt>{L("Последнее сообщение", "Last message")}</dt>
            <dd>{dateLabel(summary.end, locale, timezone)}</dd>
          </div>
        </dl>
        <p className="srv-note">
          {timezone} · {L("Отчёт создан", "Generated")} {dateLabel(metadata.generated_at, locale, timezone)}
          {" · "}
          {display(metadata.duration_sec, "", locale)} {L("с", "sec")}
        </p>
        {!!warnings.length && (
          <details>
            <summary>
              {L("Предупреждения сервера", "Server warnings")} ({warnings.length})
            </summary>
            {warnings.map((item) => (
              <p key={item}>{item}</p>
            ))}
          </details>
        )}
      </section>
      {selected ? (
        <>
          <div className="srv-stack">
            <div className="srv-row srv-select">
              <select
                value={index}
                onChange={(event) => setIndex(Number(event.target.value))}
                aria-label={L("Раздел отчёта", "Report section")}
              >
                {groups.map((group) => (
                  <optgroup key={group} label={title(group, locale)}>
                    {all.map(
                      (dataset, i) =>
                        dataset.group === group && (
                          <option key={dataset.id} value={i}>
                            {title(dataset.id, locale)}
                          </option>
                        ),
                    )}
                  </optgroup>
                ))}
              </select>
              <span>
                {index + 1} / {all.length}
              </span>
              <button
                type="button"
                className="srv-btn srv-icon"
                disabled={index === 0}
                aria-label={L("Предыдущий раздел", "Previous section")}
                onClick={() => setIndex(index - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="srv-btn srv-icon"
                disabled={index === all.length - 1}
                aria-label={L("Следующий раздел", "Next section")}
                onClick={() => setIndex(index + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
            <ReportNote id={selected.id} />
            {!!metrics.length && (
              <div className="srv-row srv-wrap srv-metrics">
                {metrics.map(({ id, value }) => (
                  <span key={id}>
                    {title(id, locale)} <strong>{display(value, id, locale)}</strong>
                  </span>
                ))}
              </div>
            )}
          </div>
          {selected.rows.length ? (
            <div className="srv-stack srv-dataset" key={selected.id}>
              <DatasetChart dataset={selected} />
              <DatasetTable dataset={selected} timezone={timezone} />
            </div>
          ) : (
            <p role="status" className="srv-box">
              {L("В этом разделе нет данных.", "No data in this section.")}
            </p>
          )}
        </>
      ) : (
        <p className="srv-box">{L("Сервер вернул только сводку.", "Only a summary is available.")}</p>
      )}
    </>
  );
}
