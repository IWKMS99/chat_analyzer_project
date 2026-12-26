import { useId, useRef, useState } from "react";
import { FileJson, Upload, X } from "lucide-react";
import { useI18n } from "../../i18n/useI18n";

interface Props {
  disabled: boolean;
  onChange: () => void;
  onSubmit: (file: File, timezone: string) => void;
}

const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const intl = Intl as typeof Intl & { supportedValuesOf?: (key: "timeZone") => string[] };
const zones = Array.from(new Set([localZone, "UTC", ...(intl.supportedValuesOf?.("timeZone") ?? [])]));

function getServerHost() {
  const runtime = globalThis as { __CHAT_ANALYZER_API_BASE_URL__?: string };
  try {
    return new URL(runtime.__CHAT_ANALYZER_API_BASE_URL__ || "/api", window.location.href).host;
  } catch {
    return window.location.host;
  }
}

export function FileUpload({ disabled, onSubmit, onChange }: Props) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [active, setActive] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [timezone, setTimezone] = useState(localZone);
  const input = useRef<HTMLInputElement>(null);
  const hintId = useId();

  function selectFile(candidate?: File) {
    if (disabled) return;
    const wrong = !!candidate && (!candidate.size || !/\.json$/i.test(candidate.name));
    setInvalid(wrong);
    setFile(candidate && !wrong ? candidate : null);
    onChange();
  }

  return (
    <form
      className="srv-box srv-upload"
      onSubmit={(event) => {
        event.preventDefault();
        if (file && !disabled) onSubmit(file, timezone);
      }}
    >
      <h2>{ru ? "Новый отчёт" : "New report"}</h2>
      <p className="srv-note" id={hintId}>
        {ru ? "Сервер " : "The server at "}
        <strong>{getServerHost()}</strong>
        {ru
          ? " получит переписку и сохранит отчёт. Его смогут открыть все, у кого есть доступ к серверу."
          : " receives your chat and stores the report. Anyone with access to that server can open it."}
      </p>
      <input
        type="file"
        accept=".json,application/json"
        ref={input}
        hidden
        disabled={disabled}
        aria-label={ru ? "Файл чата" : "Chat file"}
        onChange={(event) => {
          const next = event.currentTarget.files?.[0];
          if (next) selectFile(next);
          event.currentTarget.value = "";
        }}
      />
      <div className="srv-row">
        <button
          type="button"
          className="srv-drop"
          data-active={active}
          disabled={disabled}
          aria-describedby={hintId}
          onClick={() => input.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            if (!disabled) setActive(true);
          }}
          onDragLeave={() => setActive(false)}
          onDrop={(event) => {
            event.preventDefault();
            setActive(false);
            selectFile(event.dataTransfer.files[0]);
          }}
        >
          <FileJson size={22} aria-hidden="true" />
          <span>
            <strong>{file?.name ?? (ru ? "Выбрать файл" : "Choose file")}</strong>
            <small>
              {file
                ? new Intl.NumberFormat(locale, { style: "unit", unit: "byte" }).format(file.size)
                : ru
                  ? "Или перетащите сюда result.json из одного чата"
                  : "Or drop a single chat’s result.json here"}
            </small>
          </span>
        </button>
        {file && (
          <button
            className="srv-btn srv-icon"
            type="button"
            disabled={disabled}
            aria-label={ru ? "Убрать файл" : "Remove file"}
            onClick={() => selectFile()}
          >
            <X size={16} />
          </button>
        )}
      </div>
      {invalid && (
        <p className="srv-error" role="alert">
          {ru
            ? "Выберите непустой файл JSON из Telegram Desktop."
            : "Choose a non-empty JSON file from Telegram Desktop."}
        </p>
      )}
      <label className="srv-field">
        {ru ? "Часовой пояс отчёта" : "Report time zone"}
        <select value={timezone} disabled={disabled} onChange={(event) => setTimezone(event.target.value)}>
          {zones.map((zone) => (
            <option key={zone}>{zone}</option>
          ))}
        </select>
      </label>
      <button className="srv-btn srv-primary" type="submit" disabled={!file || disabled}>
        <Upload size={16} />
        {disabled ? (ru ? "Отправляем…" : "Uploading…") : ru ? "Отправить на сервер" : "Upload to server"}
      </button>
    </form>
  );
}
