import { graph, type Visual } from "./story-graphs";
import { album } from "./album";
import { zipSync } from "fflate";
import { font, fitted, download, canvasBlob } from "./paper";
import type { Prize } from "./recognition";
import type { Data } from "./study";
import type { useFormat } from "../../shared/ui";
import { cut } from "./shared";
type Format = ReturnType<typeof useFormat>;
export type Slide = {
  title: string;
  value: string;
  detail: string;
  label: string;
  visual: Visual;
  axis?: string[];
  caption?: string;
  result?: string;
  series?: number[];
  key?: string;
  anchor?: string;
};
export function prizeNames({ L }: Format): Record<Prize, [string, string]> {
  return {
    owl: [
      L("Ночная смена", "Night owl"),
      L("Сообщения с полуночи до шести утра", "Messages from midnight to 6 am"),
    ],
    fast: [
      L("Молниеносный ответ", "Quick reply"),
      L("Медианное время прямого ответа", "Median direct reply time"),
    ],
    podcast: [L("Свой подкаст", "The podcaster"), L("Общая длительность голосовых", "Time in voice notes")],
    novel: [
      L("Роман в письмах", "The novelist"),
      L("Средняя длина сообщения в знаках", "Average message length in characters"),
    ],
    guest: [L("Редкий гость", "Rare guest"), L("Сообщения за период", "Messages in this period")],
    starter: [
      L("Первое слово", "Conversation starter"),
      L("Начало разговора после часа тишины", "Conversations started after a quiet hour"),
    ],
    comic: [L("Смешнее всех", "The comedian"), L("Реакции со смехом", "Laughing reactions")],
    photo: [L("Фотограф", "Photographer"), L("Отправленные фотографии", "Photos sent")],
    past: [
      L("Археолог", "The archivist"),
      L("Время между сообщением и ответом", "Time between message and reply"),
    ],
    morning: [
      L("Ранняя пташка", "Early bird"),
      L("Первые сообщения дня с 4 до 10 утра", "First messages of the day from 4 to 10 am"),
    ],
    stickers: [L("Говорит стикерами", "Sticker collector"), L("Отправленные стикеры", "Stickers sent")],
    attention: [
      L("В центре внимания", "Centre of attention"),
      L("Прямые ответы от других участников", "Replies from others"),
    ],
    short: [
      L("Коротко и ясно", "Short and sweet"),
      L("Средняя длина сообщения в знаках", "Average message length in characters"),
    ],
    return: [
      L("Возвращение", "The comeback"),
      L("Начало разговора после суток тишины", "Conversations started after a quiet day"),
    ],
  };
}
export function formatAward(key: Prize, n: number, f: Format) {
  return key === "podcast" || key === "fast" || key === "past"
    ? f.duration(Math.round(n))
    : f.num(Math.round(n * 10) / 10);
}

export function storyPages(r: Data<"recognition">, f: Format, personal: boolean): Slide[] {
  const { L, num, date, duration, locale, weekdays } = f;
  const inflect = (n: number, forms: string[]) =>
    forms[n % 100 > 10 && n % 100 < 15 ? 2 : n % 10 === 1 ? 0 : n % 10 > 1 && n % 10 < 5 ? 1 : 2];
  const msgs = (n: number) =>
    L(inflect(n, ["сообщение", "сообщения", "сообщений"]), n === 1 ? "message" : "messages");
  const axis = Array.from({ length: 24 }, (_, i) => (i % 6 === 0 ? String(i + 100).slice(1) : ""));
  const labelDay = (n: number) => L(inflect(n, ["день", "дня", "дней"]), n === 1 ? "day" : "days");
  const period = new Date(r.peakDay + "T00:00:00Z");
  if (!r.total) return [];
  const s: Slide[] = [];
  s.push({
    title: L("История чата", "Our conversation"),
    value: num(r.total),
    detail: msgs(r.total) + L(" за ", " over ") + num(r.span) + " " + labelDay(r.span),
    label: L("Сообщения", "Messages"),
    visual: "timeline",
    series: r.daily.length > 1 ? r.daily : undefined,
    caption: L("Сообщения за весь период", "Messages over time"),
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
    title: L("Дни на связи", "Days in touch"),
    value: num(r.days),
    detail:
      r.span === r.days && r.days > 1
        ? L("В чате писали каждый день", "There was a message every day")
        : L("Самая длинная серия", "Longest streak") + " · " + num(r.streak) + " " + labelDay(r.streak),
    label: L("Дни общения", "Days together"),
    visual: "density",
    series: r.density.length >= 7 ? r.density : undefined,
    caption:
      r.span <= 182
        ? L("Один квадрат — один день", "One square per day")
        : L("Чем ярче, тем больше активных дней", "Brighter tiles mean more active days"),
  });
  s.push({
    title: L("Самый активный день", "The busiest day"),
    value: period.toLocaleDateString(locale === "ru" ? "ru-RU" : "en-GB", {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }),
    detail: num(r.peak) + " " + msgs(r.peak) + L(" за день", " in one day"),
    label: L("Рекорд дня", "Busiest day"),
    visual: "hours",
    series: r.peakHours,
    axis,
    caption: date(r.peakDay, true),
    anchor: r.peakId,
  });
  s.push({
    title: L("Самый активный час", "The busiest hour"),
    value: (r.peakHour < 10 ? "0" : "") + r.peakHour + ":00",
    detail:
      num(r.hours[r.peakHour]) +
      " " +
      msgs(r.hours[r.peakHour]) +
      L(" с ", " from ") +
      String(r.peakHour).padStart(2, "0") +
      L(":00 до ", ":00 to ") +
      String((r.peakHour + 1) % 24).padStart(2, "0") +
      ":00",
    label: L("Час пик", "Peak hour"),
    visual: "hours",
    series: r.hours,
    axis,
    caption: L("Сообщения по часам", "Messages by hour"),
  });
  if (r.wordCount)
    s.push({
      title: L("Слов в переписке", "Words exchanged"),
      value: num(r.wordCount),
      detail:
        L("Читать по два слова в секунду — примерно ", "At two words a second, that is about ") +
        duration(Math.max(1, Math.round(r.wordCount / 2))),
      label: L("Слова", "Words"),
      visual: "words",
      series: r.lengths,
      axis: ["1–3", "4–10", "11–20", "21+"],
      caption: L("Сколько слов было в сообщении", "Messages by word count"),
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
      title: L("Голосовые сообщения", "Voice notes"),
      value: duration(Math.round(r.seconds)),
      detail:
        r.known === r.voices
          ? num(r.known) +
            " " +
            L(inflect(r.known, ["запись", "записи", "записей"]), r.known === 1 ? "recording" : "recordings")
          : L("Известна длительность ", "Duration known for ") +
            num(r.known) +
            L(" из ", " of ") +
            num(r.voices),
      label: L("Голосовые", "Voice notes"),
      visual: "voice",
      series: r.voiceDays.length > 2 ? r.voiceDays : undefined,
      caption: L("Время в голосовых за весь период", "Recorded time across the period"),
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
      visual: "weekday",
      series: r.byWeekday,
      axis: [...weekdays],
      caption: L("Реакции по дню отправки сообщения", "Reactions by weekday of the message"),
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
  const bg =
    slide.visual === "award"
      ? ["#102c45", "#075996", "#174839"][at % 3]
      : light
        ? "#e7f3ff"
        : at % 3 === 0
          ? accent
          : ink;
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
    const size = paragraph(slide.title, 288, 75, 50, 215, 560);
    ctx.fillStyle = at % 3 === 2 ? "#bde6d8" : "#a7d8ff";
    paragraph(slide.value, 360 + size, 103, 44, 385, 680);
    ctx.fillStyle = text;
    ctx.globalAlpha *= 0.32;
    ctx.fillRect(p, 991, w - p * 2, 2);
    ctx.globalAlpha = Math.min(1, live * 3);
    print(slide.result || "", p, 1155, 104, 650);
    paragraph(slide.detail, 1200, 45, 30, 205, 470);
  } else {
    const quote = slide.visual === "quote";
    const withGraph = !!slide.series;
    paragraph(slide.title, 290, 55, 40, 173, 540);
    ctx.fillStyle = light ? accent : text;
    let used = 0;
    if (quote || slide.visual === "type") used = paragraph(slide.value, 495, quote ? 85 : 118, 40, 585, 670);
    else {
      const size = slide.visual === "timeline" ? 218 : 174;
      ctx.font = font(size, 685);
      const finalSize = Math.min(
        size,
        Math.floor(((w - 2 * p) * size) / Math.max(1, ctx.measureText(slide.value).width)),
      );
      print(slide.value, p, 665, finalSize, 685);
      used = 172;
    }
    ctx.fillStyle = text;
    paragraph(slide.detail, 552 + used, 44, 32, withGraph ? 220 : 244, 470);
  }
  ctx.restore();
  if (slide.series) graph(ctx, slide, light ? accent : text, live);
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
  signal: AbortSignal,
) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const files: Record<string, Uint8Array> = {},
    sources: string[] = [];
  for (const [i, slide] of slides.entries()) {
    signal.throwIfAborted();
    drawSlide(canvas, slide, i, slides.length, period);
    if (format === "zip")
      files["chat-" + (i + 1) + ".png"] = new Uint8Array(await (await canvasBlob(canvas)).arrayBuffer());
    else {
      sources.push(canvas.toDataURL("image/png"));
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    progress((i + 1) / slides.length);
  }
  signal.throwIfAborted();
  if (format === "zip") {
    const zipped = zipSync(files, { level: 0 });
    return download(new Blob([new Uint8Array(zipped)], { type: "application/zip" }), "chat-stories.zip");
  }
  // Never embed user-supplied HTML, JSON or text. The deck contains only reviewed images.
  const html = album(sources, ru);
  return download(new Blob([html], { type: "text/html;charset=utf-8" }), "chat-stories.html");
}
export function videoFormat() {
  if (
    typeof MediaRecorder === "undefined" ||
    !MediaRecorder.isTypeSupported ||
    !HTMLCanvasElement.prototype.captureStream
  )
    return "";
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
  signal.throwIfAborted();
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
        signal.removeEventListener("abort", stop);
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
    if (signal.aborted) return false;
    if (!parts.length) throw new Error("empty");
    return await download(
      new Blob(parts, { type: mime.split(";")[0] }),
      "chat-recap." + (mime.includes("mp4") ? "mp4" : "webm"),
    );
  } finally {
    stream.getTracks().forEach((t) => t.stop());
  }
}
