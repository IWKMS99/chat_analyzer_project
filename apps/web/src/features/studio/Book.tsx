import { useState, useRef, useEffect, useMemo } from "react";
import {
  ChevronRight,
  ChevronLeft,
  Download,
  Bookmark,
  Check,
  ArrowRight,
  FileText,
  BookOpen,
} from "lucide-react";
import { useFormat, Panel, Dialog } from "../../shared/ui";
import { useStudy, useStudio, type BookDraft } from "./studioContext";
import { StudioHeading } from "./session";
import { Loading } from "./Transcript";
import { mediaFile } from "./Attachments";
import { chapters, compose, paint, W, H, blue } from "./book-layout";
import { type Edition, uniquePhotos } from "./reading";
import type { SectionKey } from "./memories";
import { BookChapters } from "./BookChapters";
import { BookPhotos } from "./BookPhotos";
import { useBookExport } from "./useBookExport";

export function Book() {
  const session = useStudio();
  const { selection, saved, go, attachments, album, bookDraft: draft, setBookDraft: update } = session;
  const data = useStudy("book", { saved });
  const cal = useStudy("calendar", {});
  const fmt = useFormat(),
    { L, range } = fmt;
  const labels = useMemo(() => chapters(fmt), [fmt]);
  const room = selection.info.chats[selection.info.index].name;
  const [at, pick] = useState(0),
    [error, fail] = useState(false);
  const title = draft.title ?? room,
    note = draft.note || "",
    accent = draft.color || blue;
  const [linking, hold] = useState(false);
  const change = (patch: Partial<BookDraft>) => {
    update({ ...draft, ...patch });
    pick(0);
  };
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, loaded] = useState(false);
  useEffect(() => {
    document.fonts.ready.then(() => loaded(true));
  }, []);
  const figures = useMemo(() => {
    const bins = Array<number>(80).fill(0);
    if (data && cal)
      for (const d of cal.days) {
        const i = Math.max(
          0,
          Math.min(
            79,
            Math.floor(((Date.parse(d.day) - data.first) / Math.max(1, data.last - data.first)) * 80),
          ),
        );
        bins[i] += d.count;
      }
    return bins;
  }, [data, cal]);
  const ordered = useMemo(() => {
    const order = draft.order || [];
    const index = (key: SectionKey) => (order.includes(key) ? order.indexOf(key) : order.length);
    return [...(data?.sections || [])].sort((a, b) => index(a.key) - index(b.key));
  }, [data, draft.order]);
  const edition = useMemo<Edition>(() => {
    const sections = ordered.filter((s) => !draft.skip.includes(s.key));
    const filtered = sections
      .map((s) => ({
        label: draft.titles[s.key] || labels[s.key],
        lines: s.lines.filter((m) => !draft.omit.includes(m.id)),
      }))
      .filter((s) => s.lines.length);
    const embedded = filtered
      .flatMap((s) => s.lines.map((m) => (m.kind === "photo" ? mediaFile(attachments, m) : undefined)))
      .filter((f): f is File => !!f);
    return {
      title: title.trim() || L("Наша история", "Our story"),
      note,
      accent,
      period: range(selection.info.from, selection.info.to),
      sections: filtered.filter((s) => s.lines.some((m) => m.text || m.kind !== "photo")),
      photos: uniquePhotos([...embedded, ...album]).slice(0, 24),
      albumLabel: draft.titles.album || labels.album,
    };
  }, [ordered, L, range, labels, title, note, accent, draft, attachments, album, selection]);
  const sheets = useMemo(
    () =>
      !ready || !data
        ? []
        : compose(
            fmt,
            edition.title,
            edition.note,
            edition.accent,
            edition.period,
            edition.sections,
            edition.photos,
            edition.albumLabel,
          ),
    [edition, ready, data, fmt],
  );
  const pos = Math.min(at, Math.max(0, sheets.length - 1));
  useEffect(() => {
    if (!sheets.length) return;
    fail(false);
    const el = document.createElement("canvas");
    let active = true;
    paint(el, sheets[pos], pos, sheets.length, accent, figures, fmt)
      .then(() => {
        if (active && ref.current) {
          ref.current.width = W;
          ref.current.height = H;
          ref.current.getContext("2d")!.drawImage(el, 0, 0);
        }
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [pos, sheets, figures, accent, fmt]);
  const { progress, popup, show, cancel, save } = useBookExport(sheets, edition, figures, fail);
  if (!data || !sheets.length)
    return (
      <>
        <StudioHeading page="book" />
        <Loading />
      </>
    );
  return (
    <>
      <StudioHeading page="book">
        <button
          className="btn compact-save"
          aria-label={L("Скачать книгу", "Download book")}
          disabled={linking || progress !== undefined}
          onClick={() => show(true)}
        >
          <Download />
          <span>{L("Скачать", "Save")}</span>
        </button>
      </StudioHeading>
      <div className="book-layout">
        <section className="book-preview">
          <canvas ref={ref} role="img" aria-label={sheets[pos].label} width={W} height={H} />
          <div className="sheet-controls">
            <button
              className="icon-button"
              onClick={() => pick(pos - 1)}
              aria-label={L("Предыдущая страница", "Previous page")}
              disabled={!pos}
            >
              <ChevronLeft />
            </button>
            <span>
              {pos + 1} / {sheets.length}
            </span>
            <button
              className="icon-button"
              onClick={() => pick(pos + 1)}
              aria-label={L("Следующая страница", "Next page")}
              disabled={pos === sheets.length - 1}
            >
              <ChevronRight />
            </button>
          </div>
        </section>
        <Panel title={L("Ваша книга", "Your book")} className="book-controls">
          <label>
            {L("Название", "Title")}
            <input
              className="field"
              value={title}
              maxLength={100}
              onChange={(e) => change({ title: e.target.value })}
            />
          </label>
          <label>
            {L("Посвящение", "Dedication")}
            <textarea
              className="field"
              rows={2}
              value={note}
              maxLength={240}
              placeholder={L("Пара слов на обложке", "A few words on the cover")}
              onChange={(e) => change({ note: e.target.value })}
            />
          </label>
          <div className="cover-colors">
            {[
              [blue, L("Синий", "Blue")],
              ["#14273b", L("Графит", "Graphite")],
              ["#175441", L("Хвойный", "Pine")],
            ].map(([color, label]) => (
              <button
                key={color}
                aria-label={label}
                title={label}
                aria-pressed={accent === color}
                onClick={() => change({ color })}
                style={{ background: color }}
              >
                {accent === color && <Check size={16} />}
              </button>
            ))}
          </div>
          <BookChapters ordered={ordered} change={change} />
          <button className="go" onClick={() => go("messages")}>
            <Bookmark size={15} />
            {L("Выбрать сообщения", "Choose messages")}
            <ArrowRight size={14} />
          </button>
          <BookPhotos ordered={ordered} linking={linking} hold={hold} pick={pick} />
          <p className="note">
            {L(
              "Черновик хранится, пока открыт этот архив.",
              "This draft is kept until you close the archive.",
            )}
          </p>
          {error && (
            <p className="error-text" role="alert">
              {L(
                "Не удалось создать страницу. Уберите повреждённое фото и повторите.",
                "Page unavailable. Remove the damaged photo and try again.",
              )}
            </p>
          )}
          <button
            className="btn primary"
            disabled={linking || progress !== undefined}
            onClick={() => show(true)}
          >
            <Download />
            {L("Скачать книгу", "Download book")}
          </button>
          {popup && (
            <Dialog title={L("Скачать книгу", "Download book")} onClose={cancel}>
              <p>
                {L(
                  "В книге могут быть имена, цитаты и фотографии. Проверьте выбранные страницы перед отправкой.",
                  "The book may contain names, quotes and photos. Check the pages before sharing.",
                )}
              </p>
              {progress === undefined ? (
                <div className="export-options">
                  <button onClick={() => save("pdf")}>
                    <FileText />
                    {L("Скачать PDF", "Save PDF")}
                    <small>{L("Для печати", "Print")}</small>
                  </button>
                  <button onClick={() => save("html")}>
                    <BookOpen />
                    {L("Читать в браузере", "Read in browser")}
                    <small>HTML</small>
                  </button>
                </div>
              ) : (
                <>
                  <progress className="full-progress" value={progress} max={sheets.length} />
                  <button className="btn" onClick={cancel}>
                    {L("Отменить", "Cancel")}
                  </button>
                </>
              )}
            </Dialog>
          )}
        </Panel>
      </div>
    </>
  );
}
