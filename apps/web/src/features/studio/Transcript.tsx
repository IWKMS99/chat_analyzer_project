import { useState, useEffect } from "react";
import { PAGE } from "./discussions/reader";
import { Highlight } from "../../shared/Highlight";
import { BookmarkCheck, Bookmark, MessageSquareText } from "lucide-react";
import { useFormat, Dialog, Empty, Pager } from "../../shared/ui";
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
  jump,
  query,
  embedded = false,
  questionTime,
}: {
  rows: Moment[];
  focus?: string;
  chat?: number;
  compactDates?: boolean;
  jump?: (id: string) => void;
  query?: string;
  questionTime?: number;
  embedded?: boolean;
}) {
  const { date, kinds, L, duration } = useFormat();
  const { selection } = useStudio();
  const current = chat === undefined || selection.info.index === chat;
  return (
    <div className="transcript">
      {rows.map((m) => (
        <article key={m.id} className={m.id === focus ? "highlight" : ""} data-message={m.id}>
          <div className="line-heading">
            <strong dir="auto">{m.name}</strong>
            <time>
              {!compactDates && date(m.time, true) + " · "}
              {clock(m.time)}
              {questionTime !== undefined && m.id !== focus && (
                <> · +{duration((m.time - questionTime) / 1000)}</>
              )}
            </time>
            {current && (embedded || !focus ? <LineActions id={m.id} /> : <BookmarkButton id={m.id} />)}
          </div>
          {jump && m.parent && (
            <button className="reply-quote" onClick={() => jump(m.parent!.id)}>
              <strong>{m.parent.name}</strong>
              <span dir="auto">{m.parent.text || kinds[m.parent.kind]}</span>
            </button>
          )}
          {m.kind !== "text" && (
            <small>
              {m.kind === "voice" ? L("Голосовое", "Voice note") : kinds[m.kind]}{" "}
              {m.seconds !== undefined && "· " + duration(m.seconds)}
            </small>
          )}
          {m.text && (
            <p dir="auto">
              <Highlight value={m.text} query={query} />
            </p>
          )}
          {m.transcript && (
            <p dir="auto">
              <Highlight value={m.transcript} query={query} />
            </p>
          )}
          {current && <LocalMedia m={m} />}
        </article>
      ))}
    </div>
  );
}
export function centerLine(el: HTMLElement | null) {
  if (!el) return;
  const line = el.querySelector<HTMLElement>(".highlight");
  const top = line && line.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
  el.scrollTop =
    line && top !== null ? Math.max(0, top - Math.max(12, (el.clientHeight - line.offsetHeight) / 2)) : 0;
}
export function ContextView({
  id,
  chat,
  close,
  startInThread = false,
}: {
  id: string;
  chat?: number;
  startInThread?: boolean;
  close: () => void;
}) {
  const { selection } = useStudio(),
    { L } = useFormat();
  const [anchor, setAnchor] = useState(id);
  const [thread, choose] = useState(startInThread);
  const [offset, page] = useState<number>();
  const data = useStudy("readDiscussion", { id: anchor, chat, mode: thread ? "thread" : "context", offset });
  useEffect(() => {
    if (data) centerLine(document.querySelector<HTMLElement>("dialog.context-popup .transcript"));
  }, [data]);
  return (
    <Dialog
      className="context-popup"
      title={selection.info.chats[chat ?? selection.info.index]?.name || L("Переписка", "Chat")}
      onClose={close}
    >
      {data === undefined ? (
        <Loading />
      ) : !data ? (
        <Empty>{L("Сообщение недоступно", "Message unavailable")}</Empty>
      ) : (
        <>
          <div className="context-tools">
            {data.threadSize > 1 && (
              <button
                className="go"
                onClick={() => {
                  choose(!thread);
                  page(undefined);
                }}
              >
                {thread
                  ? L("Вся переписка", "Full chat")
                  : L("Ветка ответов", "Reply thread") + " · " + data.threadSize.toLocaleString()}
              </button>
            )}
            {anchor !== id && (
              <button
                className="go"
                onClick={() => {
                  setAnchor(id);
                  page(undefined);
                }}
              >
                {L("К исходному", "Original message")}
              </button>
            )}
            <Pager
              compact={L("Сообщения", "Messages")}
              total={data.total}
              limit={PAGE}
              offset={data.offset}
              onChange={page}
            />
          </div>
          <Transcript
            rows={data.rows}
            focus={anchor}
            chat={chat}
            jump={(next) => {
              setAnchor(next);
              page(undefined);
            }}
          />
        </>
      )}
    </Dialog>
  );
}
