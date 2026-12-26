import { useState, useRef, useEffect, useMemo } from "react";
import {
  ChevronRight,
  ChevronLeft,
  Download,
  ImagePlus,
  Bookmark,
  X,
  Check,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  FileText,
  BookOpen,
  Images,
} from "lucide-react";
import { useFormat, Panel, Dialog } from "../local/ui";
import {
  StudioHeading,
  useStudio,
  useStudy,
  Loading,
  Attach,
  smallText,
  mediaFile,
  clock,
  attachmentId,
} from "./session";
import { canvasBlob, imagePdf, download, font, lineWrap, fitted } from "./paper";
import type { Moment } from "./shared";
import type { SectionKey } from "./memories";
import { type Edition, readingCopy, uniquePhotos } from "./reading";
import { request, type Media } from "../library/bridge";

type Format = ReturnType<typeof useFormat>;
type PaperItem = { text: string; y: number; size: number; weight: number; color: string };
type Sheet = { cover?: boolean; photo?: File; content: PaperItem[]; label: string };
export type BookDraft = {
  title?: string;
  note?: string;
  skip: string[];
  omit: string[];
  titles: Record<string, string>;
  color?: string;
  order?: SectionKey[];
};
const W = 1240,
  H = 1754,
  P = 108;
const width = W - 2 * P;
const blue = "#075fb4",
  ink = "#13223b",
  muted = "#445770";
function chapters(fmt: Format): Record<SectionKey, string> {
  const { L } = fmt;
  return {
    start: L("С чего всё началось", "How it began"),
    afterHours: L("Когда не спалось", "Late at night"),
    ritual: L("Каждое утро, каждый вечер", "Our rituals"),
    popular: L("Самый оживлённый день", "The busiest day"),
    again: L("Снова на связи", "Back in touch"),
    moments: L("На память", "To remember"),
    album: L("Наши фотографии", "Our photographs"),
  };
}
function compose(
  fmt: Format,
  title: string,
  dedication: string,
  accent: string,
  period: string,
  records: { label: string; lines: Moment[] }[],
  photos: File[],
  albumLabel: string,
) {
  const temp = document.createElement("canvas").getContext("2d")!;
  const sheets: Sheet[] = [];
  const { L, date, kinds } = fmt;
  let items: PaperItem[] = [];
  const add = (text: string, y: number, size: number, weight: number, color: string) =>
    items.push({ text, y, size, weight, color });
  const fit = fitted(temp, title, 112, 54, width, 690);
  add(period, 170, 36, 520, "#ffffff");
  fit.lines.forEach((text, i) => add(text, 420 + i * fit.size * 1.17, fit.size, 700, "#ffffff"));
  if (dedication) {
    const d = fitted(temp, dedication.trim().replace(/\s+/g, " "), 46, 26, width, 302, 450);
    d.lines.forEach((text, i) => add(text, 1127 + i * d.size * 1.17, d.size, 450, "#ffffff"));
  }
  sheets.push({ cover: true, content: items, label: title });
  for (const section of records) {
    let y = 0;
    function next() {
      items = [];
      sheets.push({ content: items, label: section.label });
      const heading = fitted(temp, section.label, 72, 48, width, 218);
      heading.lines.forEach((t, i) => add(t, 195 + heading.size * 1.2 * i, heading.size, 650, ink));
      y = 224 + heading.size * 1.2 * heading.lines.length + 48;
    }
    next();
    for (const line of section.lines) {
      const bodySize = section.lines.length <= 4 ? 47 : 43;
      const step = Math.round(bodySize * 1.4);
      temp.font = font(bodySize, 440);
      const lines = lineWrap(temp, smallText(line, kinds), width);
      if (y + Math.min(5, lines.length) * step + 72 > 1545) next();
      const tag = line.name + "   ·   " + date(line.time, true) + "   " + clock(line.time);
      add(tag, y, 29, 600, accent);
      y += 69;
      for (const t of lines) {
        if (y > 1550) {
          next();
          add(line.name + "   ·   " + L("продолжение", "continued"), y, 29, 600, accent);
          y += 69;
        }
        add(t, y, bodySize, 440, ink);
        y += step;
      }
      y += 68;
    }
  }
  for (const photo of photos) {
    items = [];
    const label = albumLabel;
    add(label, 187, 62, 650, ink);
    sheets.push({ content: items, label, photo });
  }
  return sheets;
}

async function paint(
  canvas: HTMLCanvasElement,
  page: Sheet,
  index: number,
  total: number,
  accent: string,
  density: number[],
  fmt: Format,
) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = page.cover ? accent : "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "left";
  for (const item of page.content) {
    ctx.font = font(item.size, item.weight);
    ctx.fillStyle = item.color;
    ctx.fillText(item.text, P, item.y, width);
  }
  if (page.cover) {
    const max = Math.max(...density, 1),
      space = width / density.length;
    ctx.fillStyle = "#ffffff";
    density.forEach((n, i) => {
      const h = 5 + Math.sqrt(n / max) * 110;
      ctx.globalAlpha = 0.4 + (0.6 * n) / max;
      ctx.fillRect(P + i * space, 1580 - h, Math.max(3, space * 0.64), h);
    });
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = accent;
    ctx.fillRect(P, 95, 72, 7);
    ctx.font = font(26);
    ctx.fillStyle = muted;
    ctx.fillText(fmt.L("Из переписки", "From our chat"), P, H - 83);
    ctx.textAlign = "right";
    ctx.fillText(index + 1 + " / " + total, W - P, H - 83);
  }
  if (page.photo) {
    const src = URL.createObjectURL(page.photo);
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      const scale = Math.min(width / img.naturalWidth, 1320 / img.naturalHeight);
      const w = img.naturalWidth * scale,
        h = img.naturalHeight * scale;
      ctx.drawImage(img, (W - w) / 2, 260 + (1320 - h) / 2, w, h);
    } finally {
      URL.revokeObjectURL(src);
    }
  }
}
export function Book() {
  const session = useStudio();
  const {
    selection,
    saved,
    go,
    attachments,
    album,
    setAlbum,
    bookDraft: draft,
    setBookDraft: update,
  } = session;
  const data = useStudy("book", { saved });
  const cal = useStudy("calendar", {});
  const fmt = useFormat(),
    { L, range, locale } = fmt;
  const labels = chapters(fmt);
  const room = selection.info.chats[selection.info.index].name;
  const [at, pick] = useState(0),
    [progress, set] = useState<number>(),
    [error, fail] = useState(false);
  const title = draft.title ?? room,
    note = draft.note || "",
    accent = draft.color || blue;
  const [popup, show] = useState(false),
    [linking, hold] = useState(false),
    [photoIssue, warn] = useState("");
  const job = useRef<AbortController>();
  useEffect(() => () => job.current?.abort(), []);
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
  const swap = (i: number, j: number) => {
    const order = ordered.map((s) => s.key);
    [order[i], order[j]] = [order[j], order[i]];
    change({ order });
  };
  const libraryPhotos = ordered.flatMap((chapter) =>
    chapter.lines.filter((m) => m.kind === "photo" && attachmentId(m)),
  );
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
  }, [ordered, locale, draft, attachments, album, selection]);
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
    [edition, ready, data],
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
  }, [pos, sheets, figures]);
  const cancel = () => {
    job.current?.abort();
    show(false);
  };
  function addPhotos(incoming: File[]) {
    const valid = incoming.filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type));
    const unique = uniquePhotos([...album, ...valid]);
    setAlbum(unique.slice(0, 18));
    warn(
      unique.length > 18
        ? L("В книгу поместятся первые 18 добавленных фото.", "Only the first 18 added photos fit.")
        : valid.length < incoming.length
          ? L("Подойдут JPEG, PNG и WebP.", "Choose JPEG, PNG or WebP.")
          : "",
    );
    if (unique.length > album.length) pick(Number.MAX_SAFE_INTEGER);
  }
  async function importPhotos() {
    hold(true);
    warn("");
    const linked: File[] = [];
    try {
      for (const row of libraryPhotos) {
        const media = await request<Media>({ op: "media", uid: attachmentId(row) });
        const src = atob(media.url.split(",")[1]);
        const body = Uint8Array.from(src, (c) => c.charCodeAt(0));
        linked.push(
          new File(
            [body],
            L("Фото ", "Photo ") + fmt.date(row.time, true) + " (" + attachmentId(row) + ").jpg",
            { type: "image/jpeg", lastModified: row.time },
          ),
        );
      }
      addPhotos(linked);
    } catch {
      warn(
        L(
          "Проверьте, что фото остались в исходной папке.",
          "Make sure the photos are still in the export folder.",
        ),
      );
    } finally {
      hold(false);
    }
  }
  async function save(format: "pdf" | "html") {
    const control = new AbortController();
    job.current = control;
    const { signal } = control;
    set(0);
    fail(false);
    let saved = false;
    try {
      if (format === "pdf") {
        const el = document.createElement("canvas"),
          pages: Blob[] = [];
        for (const [i, page] of sheets.entries()) {
          signal.throwIfAborted();
          await paint(el, page, i, sheets.length, accent, figures, fmt);
          pages.push(await canvasBlob(el, "image/jpeg", 0.96));
          if (!signal.aborted) set(i + 1);
        }
        if (!signal.aborted) saved = await download(imagePdf(pages, W, H), "chat-book.pdf");
      } else {
        const html = await readingCopy(edition, fmt, signal, set);
        if (!signal.aborted) saved = await download(html, "chat-book.html");
      }
    } catch {
      if (!signal.aborted) fail(true);
    } finally {
      if (job.current === control) {
        set(undefined);
        if (saved) show(false);
      }
    }
  }
  if (!data || !sheets.length)
    return (
      <>
        <StudioHeading page="book" />
        <Loading />
      </>
    );
  const invert = (items: string[], s: string) =>
    items.includes(s) ? items.filter((i) => i !== s) : [...items, s];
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
          <h3>{L("Главы", "Chapters")}</h3>
          {ordered.map((s, i) => {
            if (s.key === "album" && !s.lines.some((m) => mediaFile(attachments, m))) return null;
            return (
              <div className="toc" key={s.key}>
                <input
                  type="checkbox"
                  aria-label={labels[s.key]}
                  checked={!draft.skip.includes(s.key)}
                  onChange={() => change({ skip: invert(draft.skip, s.key) })}
                />
                <details>
                  <summary>
                    {draft.titles[s.key] || labels[s.key]}{" "}
                    <span>{s.lines.filter((m) => !draft.omit.includes(m.id)).length}</span>
                  </summary>
                  <input
                    aria-label={L("Название главы", "Chapter title")}
                    className="field"
                    value={draft.titles[s.key] ?? labels[s.key]}
                    maxLength={72}
                    onChange={(e) => change({ titles: { ...draft.titles, [s.key]: e.target.value } })}
                  />
                  {s.key !== "album" && (
                    <div className="chapter-moves">
                      <button className="go" disabled={!i} onClick={() => swap(i, i - 1)}>
                        <ArrowUp size={14} />
                        {L("Выше", "Move up")}
                      </button>
                      <button
                        className="go"
                        disabled={i >= ordered.length - 1 || ordered[i + 1]?.key === "album"}
                        onClick={() => swap(i, i + 1)}
                      >
                        <ArrowDown size={14} />
                        {L("Ниже", "Move down")}
                      </button>
                    </div>
                  )}
                  {s.lines.map((m) => (
                    <label key={m.id}>
                      <input
                        type="checkbox"
                        checked={!draft.omit.includes(m.id)}
                        onChange={() => change({ omit: invert(draft.omit, m.id) })}
                      />
                      <span>
                        {m.name} · {smallText(m, fmt.kinds)}
                      </span>
                    </label>
                  ))}
                </details>
              </div>
            );
          })}
          <button className="go" onClick={() => go("messages")}>
            <Bookmark size={15} />
            {L("Выбрать сообщения", "Choose messages")}
            <ArrowRight size={14} />
          </button>
          <div className="book-files">
            <label className="btn">
              <ImagePlus />
              {L("Добавить фото", "Add photos")}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={(e) => {
                  addPhotos(Array.from(e.target.files || []));
                  e.target.value = "";
                }}
              />
            </label>
            <Attach compact />
            {selection.library && libraryPhotos.length > 0 && (
              <button className="btn" disabled={linking} onClick={importPhotos}>
                <Images />
                {L("Из библиотеки", "From library")}
              </button>
            )}
          </div>
          {photoIssue && (
            <p role="status" className="note">
              {photoIssue}
            </p>
          )}
          {album.map((file, i) => (
            <button
              key={i}
              aria-label={L("Убрать фото ", "Remove photo ") + file.name}
              className="remove-photo"
              onClick={() => setAlbum(album.filter((_, k) => k !== i))}
            >
              <span>{file.name}</span>
              <X size={14} />
            </button>
          ))}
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
