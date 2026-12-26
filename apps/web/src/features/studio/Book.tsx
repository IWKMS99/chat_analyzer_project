import { useState, useRef, useEffect, useMemo } from "react";
import { ChevronRight, ChevronLeft, Download, ImagePlus, Bookmark, X, Check, ArrowRight } from "lucide-react";
import { useFormat, Panel } from "../local/ui";
import { useStudio, useStudy, Loading, Attach, smallText, mediaFile, clock } from "./session";
import { canvasBlob, imagePdf, download, font, lineWrap, fitted } from "./paper";
import type { Moment } from "./shared";
import type { SectionKey } from "./memories";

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
    const d = fitted(temp, dedication, 46, 28, width, 400, 450);
    d.lines.forEach((text, i) => add(text, 1180 + i * d.size * 1.17, d.size, 450, "#ffffff"));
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
      temp.font = font(41, 440);
      const lines = lineWrap(temp, smallText(line, kinds), width);
      if (y + Math.min(5, lines.length) * 57 + 72 > 1545) next();
      const tag = line.name + "   ·   " + date(line.time, true) + "   " + clock(line.time);
      add(tag, y, 29, 600, accent);
      y += 69;
      for (const t of lines) {
        if (y > 1550) {
          next();
          add(line.name + "   ·   " + L("продолжение", "continued"), y, 29, 600, accent);
          y += 69;
        }
        add(t, y, 41, 440, ink);
        y += 57;
      }
      y += 56;
    }
  }
  for (const photo of photos) {
    items = [];
    const label = chapters(fmt).album;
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
  const sheets = useMemo(() => {
    if (!data || !ready) return [];
    const sections = data.sections.filter((s) => !draft.skip.includes(s.key));
    const filtered = sections
      .map((s) => ({
        label: draft.titles[s.key] || labels[s.key],
        lines: s.lines.filter((m) => !draft.omit.includes(m.id)),
      }))
      .filter((s) => s.lines.length);
    const embedded = filtered
      .flatMap((s) => s.lines.map((m) => (m.kind === "photo" ? mediaFile(attachments, m) : undefined)))
      .filter((f): f is File => !!f);
    return compose(
      fmt,
      title.trim() || L("Наша история", "Our story"),
      note,
      accent,
      range(selection.info.from, selection.info.to),
      filtered.filter((s) => s.lines.some((m) => m.text || m.kind !== "photo")),
      Array.from(new Set([...embedded, ...album])).slice(0, 24),
    );
  }, [data, ready, locale, draft, attachments, album]);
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
  async function pdf() {
    set(0);
    fail(false);
    try {
      const el = document.createElement("canvas"),
        pages: Blob[] = [];
      for (const [i, page] of sheets.entries()) {
        await paint(el, page, i, sheets.length, accent, figures, fmt);
        pages.push(await canvasBlob(el, "image/jpeg", 0.96));
        set(i + 1);
      }
      download(imagePdf(pages, W, H), "chat-book.pdf");
    } catch {
      fail(true);
    } finally {
      set(undefined);
    }
  }
  if (!data || !sheets.length) return <Loading />;
  const invert = (items: string[], s: string) =>
    items.includes(s) ? items.filter((i) => i !== s) : [...items, s];
  return (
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
        {data.sections.map((s) => {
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
              onChange={(e) =>
                setAlbum(
                  [
                    ...album,
                    ...Array.from(e.target.files || []).filter((f) =>
                      /^image\/(jpeg|png|webp)$/.test(f.type),
                    ),
                  ].slice(0, 18),
                )
              }
            />
          </label>
          <Attach compact />
        </div>
        {album.map((file, i) => (
          <button key={i} className="remove-photo" onClick={() => setAlbum(album.filter((_, k) => k !== i))}>
            <span>{file.name}</span>
            <X size={14} />
          </button>
        ))}
        <p className="note">
          {L(
            "PDF содержит имена и цитаты. Сверьте страницы перед отправкой. Черновик доступен, пока открыт этот чат.",
            "The PDF contains names and quotes. Review the pages before sharing. This draft lives only in the current chat.",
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
        <button className="btn primary" disabled={progress !== undefined} onClick={pdf}>
          <Download />
          {progress !== undefined ? progress + " / " + sheets.length : L("Скачать PDF", "Save PDF")}
        </button>
      </Panel>
    </div>
  );
}
