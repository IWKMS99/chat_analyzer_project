import { pad, useFormat } from "./ui";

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
