import type { AnalysisStatusResponse } from "@chat-analyzer/api-contracts";
import { useI18n } from "../../i18n/useI18n";

export function ProgressView({ status }: { status: AnalysisStatusResponse }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const phase = {
    parsing: ru ? "Читаем файл" : "Reading file",
    analyzing: ru ? "Считаем статистику" : "Calculating statistics",
    serializing: ru ? "Собираем отчёт" : "Building report",
    storing: ru ? "Сохраняем отчёт" : "Saving report",
    done: ru ? "Готово" : "Ready",
    failed: ru ? "Ошибка" : "Failed",
  };
  const title = status.status === "queued" ? (ru ? "В очереди" : "Queued") : phase[status.phase];
  return (
    <section className="srv-box" role="status">
      <div className="srv-row">
        <h2>{title}</h2>
        <strong>{status.progress_pct}%</strong>
      </div>
      <progress aria-label={title} max="100" value={status.progress_pct} />
      <p className="srv-note">
        {ru
          ? "Можно вернуться к истории. Когда расчёт закончится, откройте отчёт по его номеру."
          : "You can return to history and reopen this report by its ID when it’s ready."}
      </p>
      {status.warnings?.map((warning, index) => (
        <p key={index}>{warning}</p>
      ))}
    </section>
  );
}
