import { useState, useEffect } from "react";
import { BookmarkCheck, Bookmark, MessageSquareText } from "lucide-react";
import { useFormat, Dialog, Empty } from "../../shared/ui";
import { clock } from "../../shared/timeline";
import { useStudio, useStudy } from "./studioContext";
import { LocalMedia } from "./Attachments";
import type { Moment } from "./shared";
export function Loading() {
  const { L } = useFormat();
  const { archive } = useStudio();
  return archive.error ? null : (
    <p className="pending" role="status">
      {L("Считаем…", "Calculating…")}
    </p>
  );
}
export function BookmarkButton({ id }: { id: string }) {
  const { saved, toggle } = useStudio();
  const { L } = useFormat(),
    on = saved.includes(id);
  const title = on ? L("Убрать из книги", "Remove from book") : L("Добавить в книгу", "Add to book");
  return (
    <button
      className={"icon-button bookmark" + (on ? " marked" : "")}
      title={title}
      aria-label={title}
      aria-pressed={on}
      onClick={() => toggle(id)}
    >
      {on ? <BookmarkCheck /> : <Bookmark />}
    </button>
  );
}
export function LineActions({ id }: { id: string }) {
  const { inspect } = useStudio(),
    { L } = useFormat();
  return (
    <div className="line-actions">
      <button
        className="icon-button"
        title={L("Показать в переписке", "Show context")}
        aria-label={L("Показать в переписке", "Show context")}
        onClick={() => inspect(id)}
      >
        <MessageSquareText />
      </button>
      <BookmarkButton id={id} />
    </div>
  );
}
export function Transcript({
  rows,
  focus,
  chat,
  compactDates = false,
}: {
  rows: Moment[];
  focus?: string;
  chat?: number;
  compactDates?: boolean;
}) {
  const { date, kinds, L, duration } = useFormat();
  const { selection } = useStudio();
  const current = chat === undefined || selection.info.index === chat;
  return (
    <div className="transcript">
      {rows.map((m) => (
        <article key={m.id} className={m.id === focus ? "highlight" : ""}>
          <div className="line-heading">
            <strong dir="auto">{m.name}</strong>
            <time>
              {!compactDates && date(m.time, true) + " · "}
              {clock(m.time)}
            </time>
            {current && (!focus ? <LineActions id={m.id} /> : <BookmarkButton id={m.id} />)}
          </div>
          {m.kind !== "text" && (
            <small>
              {m.kind === "voice" ? L("Голосовое", "Voice note") : kinds[m.kind]}{" "}
              {m.seconds !== undefined && "· " + duration(m.seconds)}
            </small>
          )}
          {m.text && <p dir="auto">{m.text}</p>}
          {m.transcript && <p>{m.transcript}</p>}
          {current && <LocalMedia m={m} />}
        </article>
      ))}
    </div>
  );
}
export function ContextView({ id, chat, close }: { id: string; chat?: number; close: () => void }) {
  const { selection } = useStudio(),
    { L } = useFormat();
  const [radius, set] = useState(3);
  const data = useStudy("excerpt", { id, chat, radius });
  useEffect(() => {
    const el = document.querySelector<HTMLDialogElement>("dialog.context-popup");
    const line = el?.querySelector<HTMLElement>(".highlight");
    if (el && line)
      el.scrollTop = Math.max(0, line.offsetTop - el.clientHeight / 2 + Math.min(100, line.offsetHeight / 2));
  }, [data]);
  return (
    <Dialog
      className="context-popup"
      title={selection.info.chats[chat ?? selection.info.index]?.name || L("Переписка", "Chat")}
      onClose={close}
    >
      {!data ? (
        <Loading />
      ) : !data.rows.length ? (
        <Empty>{L("Сообщение недоступно", "Message unavailable")}</Empty>
      ) : (
        <>
          <Transcript rows={data.rows} focus={id} chat={chat} />
          {(data.next || data.previous) && radius < 80 && (
            <button className="btn" onClick={() => set(Math.min(80, radius + 8))}>
              {L("Больше сообщений", "More messages")}
            </button>
          )}
        </>
      )}
    </Dialog>
  );
}
