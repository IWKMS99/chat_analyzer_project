import type { useFormat } from "../../shared/ui";
import { clock } from "../../shared/timeline";
import { font, lineWrap, fitted } from "./paper";
import { smallText, type Moment } from "./shared";
import type { SectionKey } from "./memories";

type Format = ReturnType<typeof useFormat>;
type PaperItem = { text: string; y: number; size: number; weight: number; color: string };
type Sheet = { cover?: boolean; photo?: File; content: PaperItem[]; label: string };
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
export { W, H, blue, chapters, compose, paint };
export type { Sheet };
