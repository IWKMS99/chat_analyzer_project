import { smallText, type Moment } from "./shared";
import type { useFormat } from "../../shared/ui";
import { clock } from "../../shared/timeline";
type Format = ReturnType<typeof useFormat>;
type Chapter = { label: string; lines: Moment[] };
export type Edition = {
  title: string;
  note: string;
  period: string;
  accent: string;
  sections: Chapter[];
  photos: File[];
  albumLabel: string;
};

export function photoKey(photo: File) {
  return JSON.stringify([photo.name, photo.size, photo.lastModified]);
}

export function uniquePhotos(photos: File[]) {
  const known = new Map<string, File>();
  for (const file of photos) if (!known.has(photoKey(file))) known.set(photoKey(file), file);
  return Array.from(known.values());
}

async function cleanPhoto(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement("canvas");
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    // Re-encode pixels only. Do not include original file names or EXIF location.
    return c.toDataURL("image/jpeg", 0.92);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function esc(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Standalone, selectable text and adaptive type. Each string from the export only
// appears as escaped text, never as markup, CSS, URLs, data attributes or script.
export async function readingCopy(
  book: Edition,
  fmt: Format,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  const { L, date, kinds, locale } = fmt;
  const accent = /^#[0-9a-f]{6}$/i.test(book.accent) ? book.accent : "#075fb4";
  const paragraphs = book.sections
    .map((chapter) => {
      const quotes = chapter.lines
        .map(
          (line) =>
            "<article><header><strong>" +
            esc(line.name) +
            "</strong> · <time>" +
            esc(date(line.time, true) + " " + clock(line.time)) +
            "</time></header><p>" +
            esc(smallText(line, kinds)) +
            "</p></article>",
        )
        .join("\n");
      return "<section><h2>" + esc(chapter.label) + "</h2>" + quotes + "</section>";
    })
    .join("\n");
  const images = [];
  for (const [i, picture] of book.photos.entries()) {
    signal.throwIfAborted();
    const src = await cleanPhoto(picture);
    images.push('<img alt="' + L("Фото ", "Photo ") + (i + 1) + '" loading="lazy" src="' + src + '">');
    progress(i + 1);
  }
  signal.throwIfAborted();
  const album = images.length
    ? "<section><h2>" + esc(book.albumLabel) + "</h2>" + images.join("\n") + "</section>"
    : "";
  const html = [
    '<!doctype html><html lang="' + (locale === "ru" ? "ru" : "en") + '"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'\">",
    "<title>" + esc(book.title) + "</title><style>",
    ":root{--accent:" +
      accent +
      ";--ink:#162033;--paper:#fff}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:18px/1.6 system-ui,sans-serif;overflow-wrap:anywhere}",
    "main{max-width:44rem;margin:0 auto;padding:clamp(18px,5vw,46px)}.cover{padding:clamp(20px,6vw,54px);background:var(--accent);color:white;display:flex;flex-direction:column;justify-content:space-between;min-height:min(80vh,660px)}",
    "h1,h2{line-height:1.16;letter-spacing:-.035em;text-wrap:balance}h1{font-size:clamp(34px,7vw,60px);margin:1em 0 auto}h2{font-size:clamp(28px,5vw,40px);margin:0 0 1.16em}section{margin:4rem 0}article{margin:2em 0}article header{color:var(--accent);font-size:.88em}",
    "p{white-space:pre-wrap;margin:.36em 0}img{width:auto;height:auto;max-width:100%;max-height:90vh;margin:1.5em auto;display:block}",
    "@media(prefers-color-scheme:dark){:root{--ink:#e7edf7;--paper:#15181b}article header{color:#93ccff}}",
    "@media print{.cover,body,article header{background:white;color:black}.cover{height:85vh}section{break-before:page}article,img{break-inside:avoid}h2{break-after:avoid}}",
    '</style></head><body><main><header class="cover"><small>' +
      esc(book.period) +
      "</small><h1>" +
      esc(book.title) +
      "</h1>",
    book.note ? "<p>" + esc(book.note) + "</p>" : "",
    "</header>" + paragraphs + album + "</main></body></html>",
  ];
  return new Blob(html, { type: "text/html;charset=utf-8" });
}
