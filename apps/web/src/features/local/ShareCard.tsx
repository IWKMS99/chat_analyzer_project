import { useState, useEffect, useRef } from "react";
import { download, canvasBlob } from "../studio/paper";
import { Download } from "lucide-react";
import type { Report } from "./engine";
import { pad, useFormat } from "../../shared/ui";

// The renderer accepts no chat names, people, search terms, IDs or message excerpts.
type Summary = Pick<Report, "total" | "words" | "reactions" | "heat" | "streak" | "replies">;
function draw(
  canvas: HTMLCanvasElement,
  data: Summary,
  period: string,
  fmt: ReturnType<typeof useFormat>,
  demo: boolean,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { L, num, weekdays } = fmt;
  const ink = "#0f233f",
    muted = "#445e7c",
    blue = "#076cc9";
  const rect = (x: number, y: number, w: number, h: number, fill: string, r = 0) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  };
  const text = (s: string, x: number, y: number, size: number, color = ink, weight = 500, w = 940) => {
    ctx.fillStyle = color;
    ctx.font = weight + " " + size + 'px "DM Sans", Inter, sans-serif';
    ctx.fillText(s, x, y, w);
  };
  rect(0, 0, 1080, 1240, "#f1f7ff");
  rect(0, 0, 1080, 418, blue);
  for (const [i, height] of [24, 46, 34].entries()) rect(70 + i * 16, 105 - height, 11, height, "#fff", 5);
  text("Chat Analyzer", 130, 102, 41, "#fff", 700);
  ctx.textAlign = "right";
  text(period, 1010, 100, 32, "#fff");
  ctx.textAlign = "left";
  text(num(data.total), 62, 289, 181, "#fff", 600, 930);
  text(L("Всего сообщений", "Total messages") + (demo ? L(" · Демо", " · Demo") : ""), 72, 363, 45, "#fff");
  const cells = data.heat.flat();
  const maximum = Math.max(...cells);
  const top = cells.indexOf(maximum);
  text(L("Активность по часам", "Messages by hour"), 70, 514, 43, ink, 650);
  const colors = ["#e0e9f2", "#cddef2", "#a0cefd", "#79b8f3", "#459bea", "#1178d8", "#054e9d"];
  data.heat.forEach((row, d) => {
    text(weekdays[d], 72, 587 + d * 37, 23, muted);
    row.forEach((v, h) =>
      rect(126 + h * 37, 563 + d * 37, 32, 32, colors[maximum ? Math.ceil((6 * v) / maximum) : 0], 5),
    );
  });
  for (let h = 0; h < 24; h += 3) text(pad(h), 128 + h * 37, 856, 24, muted);
  text(
    L("Пик", "Peak") +
      " · " +
      weekdays[Math.floor(top / 24)] +
      " " +
      pad(top % 24) +
      ":00–" +
      pad(top % 24) +
      ":59 · " +
      num(maximum),
    70,
    935,
    36,
    blue,
    600,
  );
  rect(0, 1000, 1080, 240, "#fff");
  const stats = [
    [L("Слов", "Words"), data.words],
    [L("Реакций", "Reactions"), data.reactions],
    [L("Дней подряд", "Day streak"), data.streak],
  ] as const;
  stats.forEach(([label, value], i) => {
    const x = 70 + i * 330;
    text(label, x, 1084, 30, muted);
    text(num(value), x, 1172, 68, ink, 600, 292);
  });
}
export function ShareCard({ report, period, demo }: { report: Summary; period: string; demo: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fmt = useFormat();
  const { L } = fmt;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    document.fonts.ready.then(() => {
      if (!live || !ref.current) return;
      draw(ref.current, report, period, fmt, demo);
      setReady(true);
    });
    return () => {
      live = false;
    };
  }, [period, report, fmt, demo]);
  return (
    <>
      <canvas
        className="share-card"
        width={1080}
        height={1240}
        ref={ref}
        aria-label={L("Сводка без имён и текста", "Summary without names or text")}
      />
      <p className="note">
        {L(
          "В картинке только период и показатели с учётом фильтров. Название чата, имена и тексты останутся за кадром.",
          "Only the period and filtered metrics appear. The chat title, names and message text are excluded.",
        )}
      </p>
      <button
        className="btn primary"
        disabled={!ready}
        onClick={() => {
          if (!ref.current) return;
          void canvasBlob(ref.current)
            .then((blob) => download(blob, "chat-summary.png"))
            .catch(() => window.dispatchEvent(new CustomEvent("save-error")));
        }}
      >
        <Download />
        {L("Скачать PNG", "Save PNG")}
      </button>
    </>
  );
}
