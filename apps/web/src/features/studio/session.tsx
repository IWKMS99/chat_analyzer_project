import { groupFor, useSections, Subnav } from "./navigation";
import type { BookDraft } from "./Book";
import { createContext, useContext, useEffect, useId, useState, type ReactNode } from "react";
import {
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  MessageSquareText,
  FolderOpen,
  PlayCircle,
  Image,
} from "lucide-react";
import { useFormat, pad, Dialog, Empty } from "../local/ui";
import type { Archive, Selection } from "../local/useArchive";
import type { Args, Data, Task, StudyRequest } from "./study";
import { type Moment } from "./shared";
import { desktop, type Page } from "../app/hooks/useUrlState";
import { request, type Media } from "../library/bridge";

export type ChatProps = {
  librarySearch: (query: string) => void;
  archive: Archive;
  selection: Selection;
  go: (p: Page) => void;
};
type Session = ChatProps & {
  inspect: (id: string, chat?: number) => void;
  saved: string[];
  bookDraft: BookDraft;
  setBookDraft: (v: BookDraft) => void;
  toggle: (id: string) => void;
  attachments: Map<string, File>;
  attach: (files: FileList) => void;
  clearMedia: () => void;
  album: File[];
  setAlbum: (files: File[]) => void;
};
const Studio = createContext<Session | null>(null);
export function useStudio() {
  const studio = useContext(Studio);
  if (!studio) throw Error("Missing archive session");
  return studio;
}

export function useStudy<K extends Task>(op: K, args: Args<K>, enabled = true) {
  const {
    archive: { send },
    selection,
  } = useStudio();
  const key = selection.key + ";" + op + JSON.stringify(args);
  const [state, set] = useState<{ key: string; data: Data<K> }>();
  useEffect(() => {
    if (!enabled) return;
    const request = { op, args } as StudyRequest;
    return send({ type: "study", request }, (response) => {
      if (response.type === "study") set({ key, data: response.result as Data<K> });
    });
  }, [send, key, enabled]);
  return enabled && state?.key === key ? state.data : undefined;
}

export type StoredDraft = Pick<Session, "bookDraft" | "album" | "saved" | "attachments">;
export function StudioProvider({
  children,
  drafts,
  ...props
}: ChatProps & { children: ReactNode; drafts: Map<number, StoredDraft> }) {
  const room = props.selection.info.index;
  const restore = drafts.get(room);
  const [active, inspect] = useState<{ id: string; chat?: number }>();
  const [saved, setSaved] = useState<string[]>(restore?.saved ?? []);
  const [attachments, setFiles] = useState(restore?.attachments ?? new Map<string, File>());
  const [album, setAlbum] = useState<File[]>(restore?.album ?? []);
  const [bookDraft, setBookDraft] = useState<BookDraft>(
    restore?.bookDraft ?? { skip: [], omit: [], titles: {} },
  );
  useEffect(() => {
    drafts.set(room, { bookDraft, saved, attachments, album });
  }, [drafts, room, bookDraft, saved, attachments, album]);
  const context: Session = {
    ...props,
    bookDraft,
    setBookDraft,
    inspect: (id, chat) => inspect({ id, chat }),
    saved,
    toggle: (id) => setSaved((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])),
    attachments,
    attach: (files) => {
      const paths = new Map<string, File>(),
        names = new Set<string>(),
        duplicates = new Set<string>();
      for (const f of Array.from(files)) {
        if (
          !/^(image\/(?:png|jpe?g|webp)|audio\/|video\/ogg)/i.test(f.type) &&
          !/\.(?:ogg|oga|opus)$/i.test(f.name)
        )
          continue;
        const path = f.webkitRelativePath.split("/").slice(1).join("/");
        if (path) paths.set(path, f);
        if (names.has(f.name)) duplicates.add(f.name);
        else paths.set(f.name, f);
        names.add(f.name);
      }
      for (const d of duplicates) paths.delete(d);
      setFiles(paths);
    },
    clearMedia: () => setFiles(new Map()),
    album,
    setAlbum,
  };
  return (
    <Studio.Provider value={context}>
      {children}
      {active && (
        <ContextView
          key={(active.chat ?? -1) + "/" + active.id}
          {...active}
          close={() => inspect(undefined)}
        />
      )}
    </Studio.Provider>
  );
}

export function clock(ms: number) {
  const d = new Date(ms);
  return pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes());
}
export function monthName(text: string, ru: boolean, short = false) {
  return new Date(text + "-01T00:00Z")
    .toLocaleDateString(ru ? "ru-RU" : "en-GB", {
      month: short ? "short" : "long",
      year: "numeric",
      timeZone: "UTC",
    })
    .replace(" г.", "");
}
export function MonthAxis({ months }: { months: string[] }) {
  const { locale } = useFormat(),
    long = months.length > 4;
  if (months.length < 2) return null;
  const labels = long ? [months[0], months[months.length - 1]] : months;
  const year = labels[0].slice(0, 4) !== labels[labels.length - 1].slice(0, 4);
  return (
    <div className={"series-axis" + (long ? " long" : "")}>
      {labels.map((d) => (
        <span key={d}>
          {new Date(d + "-01T00:00Z")
            .toLocaleDateString(locale === "ru" ? "ru-RU" : "en-GB", {
              month: "short",
              year: year ? "2-digit" : undefined,
              timeZone: "UTC",
            })
            .replace(" г.", "")}
        </span>
      ))}
    </div>
  );
}
export function StudioHeading({ page, children }: { page: Page; children?: ReactNode }) {
  const { go } = useStudio();
  const { labels } = useSections();
  return (
    <>
      <div className="heading">
        <h1>{labels[groupFor(page)]}</h1>
        {children}
      </div>
      <Subnav page={page} go={go} />
    </>
  );
}
export function Loading() {
  const { L } = useFormat();
  const { archive } = useStudio();
  return archive.error ? null : (
    <p className="pending" role="status">
      {L("Считаем…", "Calculating…")}
    </p>
  );
}
export function smallText(m: Moment, kinds: ReturnType<typeof useFormat>["kinds"]) {
  return m.text.trim() || m.transcript || kinds[m.kind];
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
export function Attach({ compact = false }: { compact?: boolean }) {
  const { L } = useFormat(),
    { attach, attachments, clearMedia, selection } = useStudio();
  const id = useId();
  if (selection.library) return null;
  return (
    <div className="file-pick">
      <input
        hidden
        id={id}
        type="file"
        multiple
        {...{ webkitdirectory: "" }}
        onChange={(e) => {
          if (e.target.files?.length) attach(e.target.files);
          e.target.value = "";
        }}
      />
      <button className="btn" onClick={() => document.getElementById(id)?.click()}>
        <FolderOpen />
        {attachments.size ? L("Другая папка", "Change folder") : L("Папка экспорта", "Export folder")}
      </button>
      {!compact && !attachments.size && (
        <p className="note">
          {L(
            "Чтобы открыть фото и аудио, выберите папку с result.json.",
            "To open photos and audio, select the folder containing result.json.",
          )}
        </p>
      )}
      {!!attachments.size && (
        <button className="go" onClick={clearMedia}>
          {L("Отключить", "Disconnect")}
        </button>
      )}
    </div>
  );
}
export function useMedia(file?: File) {
  const [url, set] = useState<string>();
  useEffect(() => {
    if (!file) {
      set(undefined);
      return;
    }
    const u = URL.createObjectURL(file);
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url;
}
export function mediaFile(files: Map<string, File>, m: Moment) {
  return m.path
    ? files.get(m.path) || (!m.path.includes("/") ? files.get(m.path.split("/").pop()!) : undefined)
    : undefined;
}
export const attachmentId = (m: Moment) => Number(/^library\/([1-9]\d*)$/.exec(m.path || "")?.[1]) || 0;

function LibraryItem({ m }: { m: Moment }) {
  const { L } = useFormat();
  const [src, set] = useState<string>();
  const [loading, pending] = useState(false);
  const [error, fail] = useState(false);
  const photo = m.kind === "photo";
  if (src)
    return photo ? (
      <img className="line-image" src={src} alt={L("Фото из переписки", "Photo from chat")} />
    ) : (
      <audio controls src={src} preload="metadata" />
    );
  return (
    <div className="play-media">
      <button
        className="go"
        disabled={loading}
        onClick={async () => {
          pending(true);
          fail(false);
          try {
            const media = await request<Media>({ op: "media", uid: attachmentId(m) });
            set(media.url);
          } catch {
            fail(true);
          } finally {
            pending(false);
          }
        }}
      >
        {photo ? <Image size={15} /> : <PlayCircle size={15} />}
        {loading
          ? L("Открываем…", "Opening…")
          : photo
            ? L("Показать фото", "View photo")
            : L("Открыть запись", "Open recording")}
      </button>
      {error && (
        <p className="error-text" role="alert">
          {L(
            "Файл недоступен. Обновите выгрузку в библиотеке.",
            "Unavailable file. Refresh the library import.",
          )}
        </p>
      )}
    </div>
  );
}
export function LocalMedia({ m }: { m: Moment }) {
  const { attachments, selection } = useStudio();
  const { L } = useFormat();
  const file = mediaFile(attachments, m);
  const url = useMedia(file);
  if (desktop && selection.library && attachmentId(m)) return <LibraryItem key={m.path} m={m} />;
  if (!file || !url) return null;
  return m.kind === "photo" ? (
    <img loading="lazy" className="line-image" src={url} alt={L("Фото из переписки", "Photo from chat")} />
  ) : m.kind === "voice" ? (
    <audio controls preload="none" src={url} />
  ) : null;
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
function ContextView({ id, chat, close }: { id: string; chat?: number; close: () => void }) {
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

export function Playback({
  values,
  at,
  onChange,
  label,
}: {
  values: string[];
  at: number;
  onChange: (v: number) => void;
  label: string;
}) {
  const [running, play] = useState(false);
  const { L } = useFormat();
  useEffect(() => {
    if (!running) return;
    if (at >= values.length - 1) {
      play(false);
      return;
    }
    const t = setTimeout(() => onChange(at + 1), 1050);
    return () => clearTimeout(t);
  }, [at, running, values.length]);
  if (!values.length) return null;
  const move = (n: number) => {
    play(false);
    onChange(n);
  };
  const toggle = () => {
    if (at >= values.length - 1 && !running) onChange(0);
    play(!running);
  };
  return (
    <div className="playback">
      <button
        className="icon-button"
        disabled={values.length < 2}
        aria-label={running ? L("Пауза", "Pause") : L("Воспроизвести", "Play")}
        onClick={toggle}
      >
        {running ? <Pause /> : <Play />}
      </button>
      <button
        className="icon-button"
        disabled={!at}
        aria-label={L("Предыдущий период", "Previous period")}
        onClick={() => move(at - 1)}
      >
        <ChevronLeft />
      </button>
      <input
        type="range"
        min="0"
        max={values.length - 1}
        aria-label={label}
        aria-valuetext={values[at]}
        value={at}
        onChange={(e) => move(+e.target.value)}
      />
      <button
        className="icon-button"
        disabled={at >= values.length - 1}
        aria-label={L("Следующий период", "Next period")}
        onClick={() => move(at + 1)}
      >
        <ChevronRight />
      </button>
      <output>{values[at]}</output>
    </div>
  );
}

// One native control rather than one focus stop per month. The invisible
// thumb spans the selected bar's column, including on long archives.
export function ChartCursor({
  labels,
  index,
  change,
}: {
  labels: string[];
  index: number;
  change: (i: number) => void;
}) {
  const { L } = useFormat();
  if (labels.length <= 1) return null;
  return (
    <input
      type="range"
      className="chart-cursor"
      min={0}
      max={labels.length - 1}
      value={index}
      aria-label={L("Выбрать месяц на графике", "Choose a month on the chart")}
      aria-valuetext={labels[index]}
      style={{ "--interval": 100 / labels.length + "%" } as React.CSSProperties}
      onClick={(e) => change(+e.currentTarget.value)}
      onChange={(e) => change(+e.currentTarget.value)}
      onPointerMove={(e) => {
        const el = e.currentTarget,
          box = el.getBoundingClientRect();
        const i = Math.floor(((e.clientX - box.left) / box.width) * labels.length);
        el.title = labels[i] || "";
      }}
    />
  );
}
