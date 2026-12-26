import { zipSync } from "fflate";
import { font, fitted, download, canvasBlob } from "./paper";
import type { Prize } from "./recognition";
import type { Data } from "./study";
import type { useFormat } from "../local/ui";
import { cut } from "./shared";
type Format = ReturnType<typeof useFormat>;
export type Slide = {
  title: string;
  value: string;
  detail: string;
  label: string;
  visual: "hours" | "type" | "quote" | "award";
  series?: number[];
  key?: string;
  anchor?: string;
};
export function prizeNames({ L }: Format): Record<Prize, [string, string]> {
  return {
    owl: [L("Ночная смена", "Night owl"), L("сообщений с 00 до 06", "messages from midnight to 6 am")],
    fast: [
      L("Молниеносный ответ", "Quick reply"),
      L("медиана по прямым ответам", "median direct reply time"),
    ],
    podcast: [L("Свой подкаст", "The podcaster"), L("в голосовых сообщениях", "of recorded voice notes")],
    novel: [L("Роман в письмах", "The novelist"), L("знаков в среднем", "characters on average")],
    guest: [L("Редкий гость", "Rare guest"), L("сообщений за период", "messages in the period")],
    starter: [
      L("Первое слово", "Conversation starter"),
      L("разговоров после часа тишины", "conversations after an hour away"),
    ],
    comic: [L("Смешнее всех", "The comedian"), L("смеющихся реакций", "laughing reactions")],
    photo: [L("Фотограф", "Photographer"), L("фотографий", "photos")],
    past: [L("Археолог", "The archivist"), L("между сообщением и ответом", "between message and reply")],
    morning: [
      L("Ранняя пташка", "Early bird"),
      L("первых сообщений дня с 04 до 10", "first messages of the day from 4 to 10 am"),
    ],
    stickers: [L("Говорит стикерами", "Sticker collector"), L("стикеров", "stickers")],
    attention: [
      L("В центре внимания", "Centre of attention"),
      L("прямых ответов от других", "replies from others"),
    ],
    short: [L("Коротко и ясно", "Short and sweet"), L("знаков в среднем", "characters on average")],
    return: [
      L("Возвращение", "The comeback"),
      L("разговоров после суток тишины", "conversations after a day away"),
    ],
  };
}
export function formatAward(key: Prize, n: number, f: Format) {
  return key === "podcast" || key === "fast" || key === "past"
    ? f.duration(Math.round(n))
    : f.num(Math.round(n * 10) / 10);
}

export function storyPages(r: Data<"recognition">, f: Format, personal: boolean): Slide[] {
  const { L, num, date, duration } = f;
  if (!r.total) return [];
  const s: Slide[] = [];
  s.push({
    title: L("История чата", "Our conversation"),
    value: num(r.total),
    detail: L("сообщений за этот период", "messages in this period"),
    label: L("Сообщения", "Messages"),
    visual: "hours",
    series: r.hours,
  });
  if (personal && r.first?.text.trim())
    s.push({
      title: L("Первое сообщение за период", "First message in this period"),
      value: "«" + cut(r.first.text, 180) + "»",
      detail: r.first.name + " · " + date(r.first.time, true),
      label: L("С чего всё началось", "The beginning"),
      visual: "quote",
      anchor: r.first.id,
    });
  s.push({
    title: L("Дней с сообщениями", "Days with messages"),
    value: num(r.days),
    detail: L("Самая длинная серия подряд", "Longest streak") + " · " + num(r.streak) + L(" дн.", " days"),
    label: L("Дни общения", "Days together"),
    visual: "type",
  });
  s.push({
    title: L("Самый активный день", "The busiest day"),
    value: date(r.peakDay, true),
    detail: L("За день написали", "Messages that day") + " · " + num(r.peak),
    label: L("Рекорд дня", "Busiest day"),
    visual: "type",
    anchor: r.peakId,
  });
  s.push({
    title: L("Любимое время", "The busiest hour"),
    value: (r.peakHour < 10 ? "0" : "") + r.peakHour + ":00",
    detail:
      L("Сообщений за этот час по всем дням", "Messages in this hour across all days") +
      " · " +
      num(r.hours[r.peakHour]),
    label: L("Час пик", "Peak hour"),
    visual: "hours",
    series: r.hours,
  });
  if (r.wordCount)
    s.push({
      title: L("Слов в переписке", "Words exchanged"),
      value: num(r.wordCount),
      detail:
        L("Если читать по два слова в секунду, это около ", "At two words a second, that is about ") +
        duration(Math.max(1, Math.round(r.wordCount / 2))),
      label: L("Словами", "In words"),
      visual: "type",
    });
  if (personal && r.terms.length)
    s.push({
      title: L("Звучало чаще всего", "Words on repeat"),
      value: r.terms
        .slice(0, 4)
        .map((t) => t.label)
        .join("\n"),
      detail: L("Без частых служебных слов", "Excluding common function words"),
      label: L("Свой словарь", "Top words"),
      visual: "quote",
    });
  if (r.known)
    s.push({
      title: L("Голосом", "In your own voices"),
      value: duration(Math.round(r.seconds)),
      detail: L("Записей с указанной длиной", "Notes with duration") + " · " + num(r.known),
      label: L("Голосовые", "Voice notes"),
      visual: "type",
    });
  if (personal && r.leader)
    s.push({
      title: L("Больше всего сообщений", "Most messages"),
      value: cut(r.leader.name, 72),
      detail: num(r.leader.count) + L(" из ", " out of ") + num(r.total),
      label: L("Кто писал чаще", "Top author"),
      visual: "type",
    });
  if (r.reactions)
    s.push({
      title: L("Реакции", "Reactions"),
      value: num(r.reactions),
      detail: L("Максимум под одним сообщением", "Most on one message") + " · " + num(r.most?.reactions || 0),
      label: L("Реакции", "Reactions"),
      visual: "type",
      anchor: r.most?.id,
    });
  if (personal && r.most?.text && r.most.reactions)
    s.push({
      title: L("Больше всего реакций", "Most reactions"),
      value: "«" + cut(r.most.text, 180) + "»",
      detail: r.most.name + " · " + date(r.most.time, true),
      label: L("Запомнилось", "A highlight"),
      visual: "quote",
      anchor: r.most.id,
    });
  return s;
}

function spectrum(
  ctx: CanvasRenderingContext2D,
  values: number[],
  x: number,
  y: number,
  w: number,
  h: number,
  light: boolean,
  live: number,
) {
  const max = Math.max(...values, 1);
  const space = w / values.length;
  values.forEach((n, i) => {
    const level = Math.min(1, Math.max(0, live * 1.7 - (i / values.length) * 0.7));
    const height = 5 + (((h - 5) * n) / max) * (1 - (1 - level) ** 3);
    ctx.fillStyle = light ? "#0567c1" : "#ffffff";
    ctx.globalAlpha = n === max ? 1 : 0.32 + (0.44 * n) / max;
    ctx.beginPath();
    ctx.roundRect(x + i * space, y + h - height, space * 0.78, height, Math.min(space * 0.25, height / 2));
    ctx.fill();
  });
  ctx.globalAlpha = 1;
  ctx.font = font(24, 500);
  for (const i of [0, 6, 12, 18]) ctx.fillText((i < 10 ? "0" : "") + i, x + i * space, y + h + 46);
}

export function drawSlide(
  canvas: HTMLCanvasElement,
  slide: Slide,
  at: number,
  total: number,
  period: string,
  live = 1,
) {
  const ctx = canvas.getContext("2d")!;
  const w = 900,
    h = 1600,
    p = 78,
    ink = "#0b233a",
    accent = "#0768c7";
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  const light = slide.visual !== "award" && at % 3 === 1;
  const bg = slide.visual === "award" ? ink : light ? "#e7f3ff" : at % 3 === 0 ? accent : ink;
  const text = light ? ink : "#ffffff";
  ctx.globalAlpha = 1;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = text;
  const print = (s: string, x: number, y: number, size: number, weight = 500, limit = w - 2 * p) => {
    ctx.font = font(size, weight);
    ctx.fillText(s, x, y, limit);
  };
  function paragraph(value: string, top: number, max: number, min: number, height: number, weight: number) {
    const fit = fitted(ctx, value, max, min, w - p * 2, height, weight);
    fit.lines.forEach((t, i) => print(t, p, top + fit.size * (1 + 1.17 * i), fit.size, weight));
    return fit.lines.length * fit.size * 1.17;
  }
  for (const [i, bar] of [26, 48, 34].entries()) {
    ctx.beginPath();
    ctx.roundRect(p + i * 18, 141 - bar, 12, bar, 6);
    ctx.fill();
  }
  print("Chat Analyzer", p + 74, 137, 35, 680);
  ctx.textAlign = "right";
  print(at + 1 + " / " + total, w - p, 137, 29);
  ctx.textAlign = "left";
  ctx.save();
  ctx.globalAlpha = Math.min(1, live * 3);
  ctx.translate(0, 24 * (1 - Math.min(1, live * 2)) ** 2);
  if (slide.visual === "award") {
    const size = paragraph(slide.title, 300, 82, 56, 265, 660);
    ctx.fillStyle = "#92ceff";
    paragraph(slide.value, 375 + size, 94, 43, 440, 680);
    ctx.fillStyle = text;
    paragraph(slide.detail, 1040, 54, 39, 300, 500);
  } else {
    paragraph(slide.title, 300, 55, 38, 180, 550);
    ctx.fillStyle = light ? accent : text;
    const used = paragraph(
      slide.value,
      505,
      slide.visual === "quote" ? 87 : slide.visual === "hours" ? 184 : 168,
      40,
      slide.visual === "hours" ? 275 : 590,
      700,
    );
    ctx.fillStyle = text;
    paragraph(slide.detail, 570 + used, 44, 29, slide.visual === "hours" ? 165 : 232, 470);
  }
  ctx.restore();
  if (slide.series) spectrum(ctx, slide.series, p, 1080, w - p * 2, 220, light, live);
  ctx.fillStyle = text;
  ctx.globalAlpha = 0.85;
  print(period, p, 1496, 32);
  ctx.globalAlpha = 1;
}

export async function saveStory(
  slides: Slide[],
  period: string,
  format: "html" | "zip",
  ru: boolean,
  progress: (n: number) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const files: Record<string, Uint8Array> = {},
    sources: string[] = [];
  for (const [i, slide] of slides.entries()) {
    drawSlide(canvas, slide, i, slides.length, period);
    if (format === "zip")
      files["chat-" + (i + 1) + ".png"] = new Uint8Array(await (await canvasBlob(canvas)).arrayBuffer());
    else sources.push(canvas.toDataURL("image/png"));
    progress((i + 1) / slides.length);
  }
  if (format === "zip") {
    const zipped = zipSync(files, { level: 0 });
    download(new Blob([new Uint8Array(zipped)], { type: "application/zip" }), "chat-stories.zip");
    return;
  }
  // Never embed user-supplied HTML, JSON or text. The deck contains only reviewed images.
  const html =
    '<!doctype html><html lang="' +
    (ru ? "ru" : "en") +
    '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';img-src data:;style-src \'unsafe-inline\';script-src \'unsafe-inline\';base-uri \'none\'"><title>Chat Analyzer</title><style>*{box-sizing:border-box}body{margin:0;background:#101923;color:#fff;font:17px system-ui;display:grid;place-content:center;height:100dvh}img{display:block;width:100%;height:100%;object-fit:contain}main{height:min(89dvh,177vw);aspect-ratio:9/16;margin:auto}nav{display:flex;align-items:center;justify-content:space-between;gap:10px}button{background:none;color:inherit;padding:10px 22px;border:none;cursor:pointer;font-size:24px}button:disabled{opacity:.3}</style></head><body><main><img alt="Chat Analyzer" id="sheet"></main><nav><button id="prev" aria-label="' +
    (ru ? "Назад" : "Previous") +
    '">←</button><span id="num"></span><button id="next" aria-label="' +
    (ru ? "Дальше" : "Next") +
    '">→</button></nav><script>const a=' +
    JSON.stringify(sources) +
    ',view=document.getElementById("sheet"),b=document.getElementById("prev"),f=document.getElementById("next");let n=0;function go(i){n=Math.max(0,Math.min(a.length-1,i));view.src=a[n];b.disabled=!n;f.disabled=n===a.length-1;document.getElementById("num").textContent=(n+1)+" / "+a.length}b.onclick=()=>go(n-1);f.onclick=()=>go(n+1);view.onclick=e=>go(n+(e.offsetX>view.width/2?1:-1));onkeydown=e=>{if(e.key==="ArrowLeft")go(n-1);if(e.key==="ArrowRight")go(n+1)};go(0)</script></body></html>';
  download(new Blob([html], { type: "text/html;charset=utf-8" }), "chat-stories.html");
}
export function videoFormat() {
  if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) return "";
  return (
    [
      "video/mp4;codecs=avc1.42001f",
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm",
      "video/mp4",
    ].find((t) => MediaRecorder.isTypeSupported(t)) || ""
  );
}
export async function saveVideo(
  slides: Slide[],
  period: string,
  signal: AbortSignal,
  progress: (value: number) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 1280;
  const mime = videoFormat();
  if (!mime) throw new Error("video");
  const stream = canvas.captureStream(25),
    parts: Blob[] = [];
  try {
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3500000 });
    recorder.ondataavailable = (e) => {
      if (e.data.size) parts.push(e.data);
    };
    let timer = 0;
    await new Promise<void>((ok, fail) => {
      const stop = () => {
        clearInterval(timer);
        if (recorder.state !== "inactive") recorder.stop();
      };
      recorder.onstop = () => {
        clearInterval(timer);
        ok();
      };
      recorder.onerror = () => {
        clearInterval(timer);
        fail(new Error("recorder"));
      };
      signal.addEventListener("abort", stop, { once: true });
      drawSlide(canvas, slides[0], 0, slides.length, period, 0.25);
      recorder.start(600);
      const start = performance.now(),
        seconds = 3.6;
      timer = window.setInterval(() => {
        const elapsed = (performance.now() - start) / 1000,
          i = Math.floor(elapsed / seconds);
        if (i >= slides.length || signal.aborted) {
          stop();
          return;
        }
        drawSlide(canvas, slides[i], i, slides.length, period, Math.min(1, (elapsed % seconds) * 1.65));
        progress(elapsed / (seconds * slides.length));
      }, 40);
    });
    if (signal.aborted) return;
    if (!parts.length) throw new Error("empty");
    download(
      new Blob(parts, { type: mime.split(";")[0] }),
      "chat-recap." + (mime.includes("mp4") ? "mp4" : "webm"),
    );
  } finally {
    stream.getTracks().forEach((t) => t.stop());
  }
}
