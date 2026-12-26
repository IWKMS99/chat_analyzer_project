import { useEffect } from "react";
import { ArrowLeft, Download } from "lucide-react";
import { saveFile } from "../../download";
import { useI18n } from "../i18n/useI18n";
import { ReactDashboard } from "../dashboard/components/ReactDashboard";
import { AnalysesToolbar } from "./components/AnalysesToolbar";
import { FileUpload } from "./components/FileUpload";
import { ProgressView } from "./components/ProgressView";
import { useAnalysesScreen, type ServerProps } from "./hooks/useAnalysesScreen";
import "./server.css";

function requestError(error: unknown, ru: boolean) {
  const code = (error as { status?: number })?.status;
  if (code === 404)
    return ru ? "Отчёт не найден. Возможно, срок хранения истёк." : "Report not found. It may have expired.";
  if (code === 413)
    return ru ? "Размер файла превышает лимит сервера." : "The file exceeds the server upload limit.";
  if (code === 429)
    return ru
      ? "Слишком много запросов. Попробуйте через минуту."
      : "Too many requests. Try again in a minute.";
  return (
    (ru ? "Сервер не ответил на запрос." : "The server could not complete this request.") +
    (code ? ` (HTTP ${code})` : "")
  );
}

export function ServerWorkspace({ analysisId, setAnalysisId }: ServerProps) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { id, list, create, remove, start, status, dashboard } = useAnalysesScreen({
    analysisId,
    setAnalysisId,
  });
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [analysisId]);

  if (!analysisId) {
    return (
      <section className="server-workspace">
        <h1>{ru ? "Отчёты на сервере" : "Server reports"}</h1>
        <div className="srv-split">
          <div className="srv-stack">
            <FileUpload disabled={create.isPending} onSubmit={start} onChange={create.reset} />
            {create.error && (
              <p role="alert" className="srv-error">
                {requestError(create.error, ru)}
              </p>
            )}
          </div>
          <div className="srv-stack">
            <AnalysesToolbar
              items={list.data?.items ?? []}
              loading={list.isLoading}
              failed={list.isError}
              busy={create.isPending}
              deletingId={remove.isPending ? remove.variables?.analysisId : undefined}
              onRefresh={() => list.refetch()}
              refreshing={list.isFetching}
              onSelect={setAnalysisId}
              onDelete={(analysisId) => remove.mutate({ analysisId })}
            />
            {remove.error && (
              <p role="alert" className="srv-error">
                {requestError(remove.error, ru)}
              </p>
            )}
          </div>
        </div>
      </section>
    );
  }

  const failed = status.error ? status : dashboard.error ? dashboard : null;
  const result = status.data;
  const data = dashboard.data;
  return (
    <section className="server-workspace">
      <div className="srv-row srv-wrap">
        <button className="srv-btn" type="button" onClick={() => setAnalysisId(null)}>
          <ArrowLeft size={16} />
          {ru ? "Все отчёты" : "All reports"}
        </button>
        {data && !failed && (
          <button
            type="button"
            className="srv-btn"
            onClick={() => saveFile(`report-${id}.json`, JSON.stringify(data), "application/json")}
          >
            <Download size={16} />
            {ru ? "Отчёт JSON" : "Report JSON"}
          </button>
        )}
      </div>
      <h1 title={id}>
        {ru ? "Отчёт" : "Report"} {id && "#" + id.slice(0, 8)}
      </h1>
      {!id ? (
        <p className="srv-error" role="alert">
          {ru ? "Неверный номер отчёта." : "Invalid report ID."}
        </p>
      ) : failed ? (
        <div className="srv-box">
          <p className="srv-error" role="alert">
            {requestError(failed.error, ru)}
          </p>
          <button
            type="button"
            className="srv-btn"
            disabled={failed.isFetching}
            onClick={() => failed.refetch()}
          >
            {ru ? "Повторить" : "Retry"}
          </button>
        </div>
      ) : result?.status === "failed" ? (
        <section className="srv-box">
          <h2 className="srv-error" role="alert">
            {ru ? "Не удалось создать отчёт" : "Report failed"}
          </h2>
          <p>
            {ru
              ? "Проверьте, что выбрали файл JSON из одного чата с сообщениями. Вернитесь в историю, чтобы загрузить другой файл."
              : "Check that the JSON file contains a single chat with messages. Go back to all reports to upload another file."}
          </p>
          {result.error_code && <small>{result.error_code}</small>}
          {result.error_message && (
            <details>
              <summary>{ru ? "Ответ сервера" : "Server details"}</summary>
              <p>{result.error_message}</p>
            </details>
          )}
        </section>
      ) : result && result.status !== "done" ? (
        <ProgressView status={result} />
      ) : data ? (
        <ReactDashboard key={id} dashboard={data} />
      ) : (
        <div className="srv-box" role="status">
          <p>{ru ? "Загружаем отчёт…" : "Loading report…"}</p>
          <progress aria-label={ru ? "Загрузка" : "Loading"} />
        </div>
      )}
    </section>
  );
}
