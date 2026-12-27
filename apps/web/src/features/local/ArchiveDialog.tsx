import notices from "../../notices.txt?raw";
import { useRef, useState } from "react";
import { Check, FolderOpen, ShieldCheck } from "lucide-react";
import type { Selection } from "./useArchive";
import { Dialog, useFormat } from "../../shared/ui";
import { desktop, offline } from "../app/hooks/useUrlState";

function Steps() {
  const { L } = useFormat();
  return (
    <ol className="steps">
      <li>
        {L(
          "Откройте чат в Telegram Desktop на компьютере.",
          "Open the chat in Telegram Desktop on your computer.",
        )}
      </li>
      <li>
        {L("В меню чата выберите «Экспорт истории чата».", "In the chat menu choose “Export chat history”.")}
      </li>
      <li>
        {L(
          "Выберите JSON. Если хотите собрать книгу с фото или послушать голосовые, отметьте их при экспорте.",
          "Choose JSON. Include photos or voice notes if you want to see them in a book or play them back.",
        )}
      </li>
      <li>{L("Откройте здесь файл result.json.", "Open result.json here.")}</li>
    </ol>
  );
}
export function ArchiveDialog({
  selection,
  open,
  onClose,
  picker,
  library,
  loading,
}: {
  selection?: Selection;
  open: (file?: File, index?: number, extra?: File[]) => void;
  onClose: () => void;
  picker: boolean;
  library?: () => void;
  loading: boolean;
}) {
  const { num, L } = useFormat();
  const fileInput = useRef<HTMLInputElement>(null);
  const [query, set] = useState("");
  const info = selection?.info;
  const [drag, setDrag] = useState(false);
  const options = info?.chats
    .map((chat, index) => ({ ...chat, index }))
    .filter((c) => c.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <Dialog
      title={picker ? L("Чаты", "Chats") : L("Открыть чат Telegram", "Open Telegram chat")}
      onClose={onClose}
    >
      {picker && info && (
        <>
          {info.chats.length > 6 && (
            <input
              type="search"
              value={query}
              onChange={(e) => set(e.target.value)}
              aria-label={L("Найти чат", "Find chat")}
              placeholder={L("Найти чат", "Find chat")}
            />
          )}
          <div className="chat-options chat-picker">
            {options?.map((c) => (
              <button
                key={c.index}
                aria-current={info.index === c.index ? "true" : undefined}
                disabled={!c.count || loading}
                onClick={() => (info.index === c.index ? onClose() : open(undefined, c.index))}
              >
                {info.index === c.index && <Check />}
                <span dir="auto">{c.name}</span>
                <small>{num(c.count)}</small>
              </button>
            ))}
            {!options?.length && <p>{L("Чатов не найдено", "No chats found")}</p>}
          </div>
          {info.skipped > 0 && (
            <p className="note">
              {L(
                "Пропущено служебных, повторных и некорректных записей",
                "Skipped service, duplicate and invalid records",
              )}{" "}
              · {num(info.skipped)}
            </p>
          )}
        </>
      )}
      <input
        ref={fileInput}
        type="file"
        multiple
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) open(f, undefined, Array.from(e.target.files || []).slice(1));
        }}
      />
      {picker && info ? (
        <button className="btn" disabled={loading} onClick={() => fileInput.current?.click()}>
          <FolderOpen />
          {selection.demo
            ? L("Открыть свой JSON", "Open your JSON")
            : L("Открыть другой файл", "Open another file")}
        </button>
      ) : (
        <>
          <button
            className={"drop-zone" + (drag ? " drag" : "")}
            disabled={loading}
            onClick={() => fileInput.current?.click()}
            onDragOver={(e) => {
              e.stopPropagation();
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.stopPropagation();
              e.preventDefault();
              const f = e.dataTransfer.files[0];
              if (f) open(f, undefined, Array.from(e.dataTransfer.files).slice(1));
            }}
          >
            <FolderOpen size={28} />
            <strong>{L("Выберите или перетащите result.json", "Choose or drop result.json")}</strong>
            <span>
              {L("Один или несколько JSON, всего до 128 МиБ", "One or more JSON files, 128 MiB total")}
            </span>
          </button>
          {library && (
            <button className="go" onClick={library}>
              {L(
                "Большой архив или голосовые? Открыть библиотеку",
                "Large archive or voice notes? Open the library",
              )}
            </button>
          )}
          <p className="privacy-note">
            <ShieldCheck />
            {L("Переписка останется на этом устройстве.", "Your chats stay on this device.")}
          </p>
          <h3>{L("Как получить файл", "How to export")}</h3>
          <Steps />
        </>
      )}
      {!selection?.demo && (
        <button className={picker ? "go" : "btn"} disabled={loading} onClick={() => open()}>
          {L("Открыть демочат", "Open demo chat")}
        </button>
      )}
    </Dialog>
  );
}

export function HelpDialog({ onClose, privacy = false }: { onClose: () => void; privacy?: boolean }) {
  const { L } = useFormat();
  return (
    <Dialog title={L("Как это работает", "How it works")} onClose={onClose}>
      <p>
        {L(
          "Демочат вымышленный. Откройте свой JSON или перетащите его на экран. В полном экспорте переключайте чаты по названию сверху.",
          "The demo is fictional. Open your JSON or drop it on the dashboard. For account exports, switch chats via the name at the top.",
        )}
      </p>
      <Steps />
      <details open={privacy} className="help-topic">
        <summary>{L("Где хранится переписка", "Where messages live")}</summary>
        {desktop ? (
          <>
            <p>
              {L(
                "«Открыть чат» загружает файл в память на время просмотра. Книги и подборки нужно сохранить до смены файла или закрытия окна.",
                "Open chat holds the file in memory. Save your books and selections before changing files or closing the window.",
              )}
            </p>
            <p>
              {L(
                "Библиотека хранит сообщения и расшифровки в зашифрованной базе. Она блокируется через 15 минут бездействия. Восстановить забытый пароль нельзя.",
                "The library keeps messages and transcripts in an encrypted database. It locks after 15 minutes of inactivity. A forgotten password cannot be recovered.",
              )}
            </p>
            <p>
              {L(
                "Исходный JSON, медиа и сохранённые отчёты остаются обычными файлами. Для доступа к фото и записям оставьте папку выгрузки на месте.",
                "The original JSON, media and exported reports stay outside the database. Keep the export folder in place to access photos and recordings.",
              )}
            </p>
          </>
        ) : (
          <p>
            {L(
              "Локальный режим хранит чат в памяти вкладки до перезагрузки или замены файла. Сохраняются только язык и тема.",
              "Local mode holds chats in memory until you reload or replace the file. Only language and theme are saved.",
            )}
          </p>
        )}
        {!offline && (
          <p>
            {L(
              "В разделе «Серверные отчёты» выбранный там файл загружается на сервер. Отчёты видят все, у кого есть доступ к этому серверу.",
              "Files you submit in Server reports go to your server. Anyone with access to it can view the reports.",
            )}
          </p>
        )}
      </details>
      <details className="help-topic">
        <summary>{L("Как считаются показатели", "How metrics work")}</summary>
        <p>
          {L(
            "Время берём из поля date. При явном часовом поясе или единственной метке Unix пересчитываем в UTC. Дни считаем по календарю.",
            "We use the clock in date, converting explicit offsets or Unix-only timestamps to UTC. Days follow the calendar.",
          )}
        </p>
        <p>
          {L(
            "Для времени ответа берём медиану прямых ответов другим людям, когда обе реплики есть в файле. Фильтр действует на ответ.",
            "Reply time is the median delay of explicit replies to other people when both messages exist. Filters apply to the reply.",
          )}
        </p>
      </details>
      <details className="notices help-topic">
        <summary>{L("Лицензии", "Licenses")}</summary>
        <p>{notices}</p>
      </details>
    </Dialog>
  );
}
