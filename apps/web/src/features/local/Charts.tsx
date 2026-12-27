import { useEffect, useRef, useState, useMemo } from "react";
import { ChevronDown, ArrowUpRight } from "lucide-react";
import { Dialog, Panel, Go, dayCount, pad, useFormat } from "../../shared/ui";
import { type Bucket, defaultBucket, timeline, ticks } from "./series";
import type { Report, Filters } from "./engine";

export type Drill = (patch: Filters) => void;
export function Timeline({
  report,
  from,
  to,
  drill,
}: {
  report: Report;
  from: string;
  to: string;
  drill: Drill;
}) {
  const { num, messageCount, date, L, range, locale } = useFormat();
  const [interval, change] = useState<Bucket>(() => defaultBucket(from, to));
  const count = dayCount(from, to);
  const options: Record<Bucket, string> = {
    day: L("По дням", "Daily"),
    week: L("По неделям", "Weekly"),
    month: L("По месяцам", "Monthly"),
    year: L("По годам", "Yearly"),
  };
  const allowed: Bucket[] =
    count > 11000
      ? ["year"]
      : count > 2100
        ? ["month", "year"]
        : count > 366
          ? ["week", "month", "year"]
          : ["day", "week", "month"];
  const bucket = allowed.includes(interval) ? interval : defaultBucket(from, to);
  const hourly = from === to;
  const data = useMemo(
    () =>
      hourly
        ? Array.from({ length: 24 }, (_, i) => ({
            from,
            to,
            count: report.heat.reduce((sum, row) => sum + row[i], 0),
          }))
        : timeline(report.daily, from, to, bucket),
    [report, from, to, bucket, hourly],
  );
  function readBucket(i: number) {
    const d = data[i];
    if (!d?.count) return;
    drill(hourly ? { hour: i } : { from: d.from, to: d.to });
  }
  const peak = data.reduce((a, b) => (a.count >= b.count ? a : b));
  const steps = ticks(peak.count);
  const max = steps[steps.length - 1];
  const [focus, set] = useState<number>();
  const [width, resize] = useState(600);
  const plot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const observer = new ResizeObserver((entries) => resize(entries[0].contentRect.width));
    observer.observe(plot.current!);
    return () => observer.disconnect();
  }, []);
  const bars = hourly || data.length < 8;
  const axis = Math.max(32, num(max).length * 8 + 13);
  const w = Math.max(60, width - axis - 4),
    h = width > 450 ? 179 : 150;
  const x = (i: number) => axis + (bars ? ((i + 0.5) * w) / data.length : (i * w) / (data.length - 1));
  const y = (value: number) => h + 8 - (h * value) / max;
  const points = data.map((v, i) => x(i) + "," + y(v.count)).join(" ");
  const active = focus !== undefined && data[focus] ? focus : undefined;
  const stride = Math.max(
    1,
    Math.ceil((data.length - 1) / Math.max(2, Math.floor(w / (bucket === "month" ? 92 : 78)))),
  );
  const selected = active === undefined ? undefined : data[active];
  const label = (day: string) =>
    bucket === "year"
      ? day.slice(0, 4)
      : bucket === "month"
        ? new Date(day).toLocaleDateString(locale, { month: "short", year: "2-digit", timeZone: "UTC" })
        : date(day);
  return (
    <Panel
      title={L("Динамика сообщений", "Message history")}
      className="timeline"
      action={
        hourly ? (
          <span className="note">{L("По часам", "Hourly")}</span>
        ) : (
          <label className="select small">
            {options[bucket]}
            <ChevronDown size={15} />
            <select
              aria-label={L("Группировка по времени", "Group by time")}
              value={bucket}
              onChange={(e) => {
                change(e.target.value as Bucket);
                set(undefined);
              }}
            >
              {allowed.map((k) => (
                <option key={k} value={k}>
                  {options[k]}
                </option>
              ))}
            </select>
          </label>
        )
      }
    >
      <div className="plot" ref={plot} onMouseLeave={() => set(undefined)}>
        <svg width="100%" height={h + 39} role="img" aria-label={L("Количество сообщений", "Message counts")}>
          {steps.map((step) => (
            <g key={step}>
              <text x={axis - 10} y={y(step) + 4} textAnchor="end">
                {num(step)}
              </text>
              <line
                x1={axis}
                y1={y(step)}
                x2={width}
                y2={y(step)}
                stroke="var(--grid)"
                strokeDasharray={step ? "4 4" : undefined}
              />
            </g>
          ))}
          {bars ? (
            data.map((d, i) => {
              const bw = Math.min((w / data.length) * 0.62, 48);
              return (
                <rect
                  key={i}
                  x={x(i) - bw / 2}
                  width={bw}
                  y={y(d.count)}
                  height={h + 8 - y(d.count)}
                  fill="var(--chart)"
                  rx={2}
                />
              );
            })
          ) : (
            <>
              <polygon
                points={axis + "," + y(0) + " " + points + " " + x(data.length - 1) + "," + y(0)}
                fill="var(--chart)"
                opacity=".095"
              />
              <polyline
                fill="none"
                stroke="var(--chart)"
                strokeWidth="2.35"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={points}
              />
            </>
          )}
          {data.map(
            (d, i) =>
              i % stride === 0 && (
                <text
                  key={i}
                  y={h + 32}
                  x={x(i)}
                  textAnchor={x(i) - axis < 25 ? "start" : width - x(i) < 36 ? "end" : "middle"}
                >
                  {hourly ? pad(i) + ":00" : label(d.from)}
                </text>
              ),
          )}
          {active !== undefined && selected && (
            <g>
              <line
                stroke="var(--chart)"
                strokeDasharray="3 3"
                x1={x(active)}
                x2={x(active)}
                y1="2"
                y2={y(0)}
              />
              <circle
                cx={x(active)}
                cy={y(selected.count)}
                r="4.5"
                fill="var(--chart)"
                stroke="var(--surface)"
                strokeWidth="2"
              />
            </g>
          )}
        </svg>
        <button
          type="button"
          className="inspect-graph"
          style={{ left: axis, bottom: 30 }}
          aria-label={L(
            "Выберите дату стрелками и нажмите Enter, чтобы читать сообщения",
            "Choose a date with arrow keys, then press Enter to read messages",
          )}
          onPointerMove={(e) => {
            const ratio = (e.clientX - e.currentTarget.getBoundingClientRect().left) / w;
            set(
              Math.max(
                0,
                Math.min(
                  data.length - 1,
                  bars ? Math.floor(ratio * data.length) : Math.round(ratio * (data.length - 1)),
                ),
              ),
            );
          }}
          onFocus={() => set((old) => old ?? data.indexOf(peak))}
          onBlur={() => set(undefined)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
              e.preventDefault();
              set(Math.max(0, Math.min(data.length - 1, (active ?? 0) + (e.key === "ArrowRight" ? 1 : -1))));
            }
          }}
          onClick={(e) => {
            const ratio = (e.clientX - e.currentTarget.getBoundingClientRect().left) / w;
            const i = e.detail
              ? Math.min(
                  data.length - 1,
                  Math.max(0, bars ? Math.floor(ratio * data.length) : Math.round(ratio * (data.length - 1))),
                )
              : active;
            if (i !== undefined) readBucket(i);
          }}
        />
        {active !== undefined && selected && (
          <span
            className="tooltip"
            role="status"
            style={{
              left: Math.min(width - 90, Math.max(90, x(active))),
              top: Math.max(4, y(selected.count) - 46),
            }}
          >
            {hourly ? pad(active) + ":00" : range(selected.from, selected.to)} · <b>{num(selected.count)}</b>
          </span>
        )}
      </div>
      <button className="peak" onClick={() => readBucket(data.indexOf(peak))}>
        <ArrowUpRight />
        <span>
          {L("Пик", "Peak")} ·{" "}
          {hourly
            ? pad(data.indexOf(peak)) + ":00"
            : peak.from === peak.to
              ? date(peak.from)
              : range(peak.from, peak.to)}
        </span>
        <b>{messageCount(peak.count)}</b>
      </button>
    </Panel>
  );
}

export function Heatmap({ report, drill, more }: { report: Report; drill: Drill; more?: () => void }) {
  const { weekdays, L, num } = useFormat();
  const cells = report.heat.flat();
  const [picker, show] = useState<number>();
  const open = (n: number) => {
    if (window.matchMedia("(pointer: coarse), (max-width: 730px)").matches) show(n);
    else if (cells[n]) drill({ weekday: Math.floor(n / 24), hour: n % 24 });
  };
  const peak = Math.max(...cells);
  const [focus, set] = useState<number>();
  const active = focus ?? cells.indexOf(peak);
  const label = (n: number) =>
    weekdays[Math.floor(n / 24)] + " " + pad(n % 24) + ":00–" + pad(n % 24) + ":59 · " + num(cells[n]);
  return (
    <Panel
      title={L("Активность по часам", "When people write")}
      className="heat-panel"
      action={more && <Go onClick={more} label={L("Подробнее", "Details")} />}
    >
      <div className="heat" onMouseLeave={() => set(undefined)}>
        {report.heat.map((row, d) => (
          <div className="heat-row" key={d}>
            <span>{weekdays[d]}</span>
            {row.map((v, h) => {
              const n = d * 24 + h;
              return (
                <button
                  key={n}
                  className={"cell level-" + (v ? Math.max(1, Math.ceil((6 * v) / (peak || 1))) : 0)}
                  aria-label={label(n)}
                  tabIndex={n === active ? 0 : -1}
                  data-empty={!v}
                  onKeyDown={(e) => {
                    const by = (
                      { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -24, ArrowDown: 24 } as Record<string, number>
                    )[e.key];
                    if (!by) return;
                    e.preventDefault();
                    const next = Math.max(0, Math.min(167, n + by));
                    e.currentTarget.closest(".heat")?.querySelectorAll("button")[next].focus();
                  }}
                  onFocus={() => set(n)}
                  onBlur={() => set(undefined)}
                  onMouseEnter={() => set(n)}
                  onClick={() => open(n)}
                />
              );
            })}
          </div>
        ))}
        <div className="heat-row hour-labels">
          <span />
          {report.heat[0].map((_, i) => (
            <span key={i}>{i % 3 === 0 ? pad(i) : ""}</span>
          ))}
        </div>
      </div>
      <footer className="heat-key">
        <span aria-live="polite">
          {focus === undefined ? L("Пик · ", "Peak · ") : ""}
          {label(active)}
        </span>
        <span>
          {L("Реже", "Less")}
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <i key={i} className={"level-" + i} />
          ))}
          {L("Чаще", "More")}
        </span>
      </footer>
      {picker !== undefined && (
        <Dialog title={L("Выберите час", "Pick an hour")} onClose={() => show(undefined)}>
          <div className="pick-day">
            {weekdays.map((label, d) => (
              <button
                key={label}
                className={d === Math.floor(picker / 24) ? "btn chosen" : "btn"}
                onClick={() => show(d * 24 + (picker % 24))}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="pick-hour">
            {report.heat[Math.floor(picker / 24)].map((v, h) => (
              <button
                key={h}
                className={h === picker % 24 ? "chosen" : ""}
                disabled={!v}
                onClick={() => {
                  show(undefined);
                  drill({ weekday: Math.floor(picker / 24), hour: h });
                }}
              >
                {pad(h)}:00<small>{num(v)}</small>
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </Panel>
  );
}

export function Rhythm({ report, drill }: { report: Report; drill: Drill }) {
  const { weekdays, L, num, duration } = useFormat();
  const days = report.heat.map((row) => row.reduce((a, b) => a + b, 0));
  return (
    <>
      <Panel title={L("Дни недели", "Days of the week")}>
        <div className="day-bars">
          {days.map((n, i) => (
            <button key={i} disabled={!n} onClick={() => drill({ weekday: i })}>
              <span>{weekdays[i]}</span>
              <div>
                <i style={{ width: (100 * n) / Math.max(...days) + "%" }} />
              </div>
              <b>{num(n)}</b>
            </button>
          ))}
        </div>
      </Panel>
      <Panel title={L("Ритм переписки", "Chat rhythm")} className="wide">
        <dl className="stats">
          {[
            [L("Дней подряд", "Longest streak"), num(report.streak)],
            [L("Прямых ответов", "Direct replies"), num(report.replies)],
            [L("Медиана ответа", "Median reply time"), duration(report.medianSec)],
            [
              L("Начато бесед", "Conversations started"),
              num(report.people.reduce((sum, p) => sum + p.starts, 0)),
            ],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="note">
          {L(
            "Новую беседу отсчитываем с первого сообщения и после каждой паузы от часа. Для медианы учитываем прямые ответы другим людям, если исходное сообщение есть в чате.",
            "The first message and gaps of at least an hour start conversations. Median time includes direct replies to others with a known original message.",
          )}
        </p>
      </Panel>
    </>
  );
}
