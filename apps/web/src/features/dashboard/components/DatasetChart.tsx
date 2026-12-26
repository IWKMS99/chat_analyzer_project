import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../../i18n/useI18n";
import type { ChartPoint, Dataset } from "../model";
import { columnTitle, display, isRatio, title } from "../lib/formatters";
import { chartOptions, chartPoints, scale } from "../lib/transformers";

interface PlotProps {
  points: ChartPoint[];
  metric: string;
  axis: string;
}

function Ranking({ points, metric, axis }: PlotProps) {
  const { locale, L } = useI18n();
  const min = Math.min(0, points[points.length - 1].value);
  const max = Math.max(0, points[0].value);
  const extent = max - min || 1;
  return (
    <div>
      {points.length > 8 && <p className="srv-note">{L("Первые 8 по убыванию", "Top 8 by value")}</p>}
      {points.slice(0, 8).map(({ label, value }) => (
        <div className="srv-rank" key={label}>
          <span title={label}>{display(label, axis, locale)}</span>
          <span className="srv-track">
            <i
              style={{
                width: (Math.abs(value) / extent) * 100 + "%",
                left: ((Math.min(value, 0) - min) / extent) * 100 + "%",
              }}
            />
          </span>
          <span>{display(value, metric, locale)}</span>
        </div>
      ))}
    </div>
  );
}

function Timeline({ points, metric, axis }: PlotProps) {
  const { locale } = useI18n();
  const root = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [focus, setFocus] = useState<number | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, []);
  const { ticks, start, end } = useMemo(() => scale(points, isRatio(metric)), [points, metric]);
  const peak = useMemo(
    () => points.reduce((best, point, i) => (point.value > points[best].value ? i : best), 0),
    [points],
  );
  const index = Math.min(points.length - 1, focus ?? peak);
  const active = points[index];
  const left = 12 + Math.max(...ticks.map((tick) => display(tick, metric, locale).length)) * 7;
  const right = Math.max(left + 20, width - 3);
  const height = width < 500 ? 152 : 182;
  const first = points[0].position;
  const bins = points[points.length - 1].position - first + 1;
  const step = (right - left) / bins;
  const barWidth = Math.max(1, Math.min(42, step * 0.76));
  const x = (point: ChartPoint) => left + (point.position - first + 0.5) * step;
  const y = (value: number) => 10 + ((end - value) / (end - start)) * height;
  const label = (point: ChartPoint) =>
    display(axis === "hour" ? Number(point.label) : point.label, axis, locale);
  const text = label(active) + " · " + display(active.value, metric, locale);
  const path = points.map((p) => `M${x(p)},${y(0)}V${y(p.value)}`).join("");
  const stride = Math.ceil((axis === "date_only" ? 92 : 62) / step);
  const labels = points.filter((p) => (p.position - first) % stride === 0);
  return (
    <div ref={root} className="srv-timeline">
      <output>{text}</output>
      <svg
        width="100%"
        height={height + 42}
        role="slider"
        tabIndex={0}
        aria-label={title(axis, locale)}
        aria-valuemin={1}
        aria-valuemax={points.length}
        aria-valuenow={index + 1}
        aria-valuetext={text}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft" || event.key === "ArrowDown") setFocus(Math.max(0, index - 1));
          else if (event.key === "ArrowRight" || event.key === "ArrowUp")
            setFocus(Math.min(points.length - 1, index + 1));
          else if (event.key === "Home") setFocus(0);
          else if (event.key === "End") setFocus(points.length - 1);
          else return;
          event.preventDefault();
        }}
        onPointerMove={(event) => {
          const cursor = event.clientX - event.currentTarget.getBoundingClientRect().left;
          setFocus(
            points.reduce(
              (best, p, i) => (Math.abs(x(p) - cursor) < Math.abs(x(points[best]) - cursor) ? i : best),
              0,
            ),
          );
        }}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke="var(--rule)" />
            <text x={left - 9} y={y(tick) + 4} textAnchor="end">
              {display(tick, metric, locale)}
            </text>
          </g>
        ))}
        <path d={path} fill="none" stroke="var(--accent)" strokeWidth={barWidth} opacity=".82" />
        <line
          x1={x(active)}
          x2={x(active)}
          y1={y(0)}
          y2={y(active.value)}
          stroke="var(--accent)"
          strokeWidth={barWidth}
        />
        <circle
          cx={x(active)}
          cy={y(active.value)}
          r="4"
          stroke="var(--surface)"
          strokeWidth="1.5"
          fill="var(--accent)"
        />
        {labels.map((point) => {
          const half = label(point).length * 3.4;
          return (
            <text
              key={point.label}
              y={height + 32}
              textAnchor="middle"
              x={Math.max(left, Math.min(right - half, x(point)))}
            >
              {label(point)}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

export function DatasetChart({ dataset }: { dataset: Dataset }) {
  const { locale, L } = useI18n();
  const options = useMemo(() => chartOptions(dataset), [dataset]);
  const [selected, setSelected] = useState(-1);
  const index = options?.canSum ? selected : Math.max(selected, 0);
  const choice = options?.values[index] ?? null;
  const points = useMemo(() => options && chartPoints(dataset, options, choice), [dataset, options, choice]);
  if (!options || !points?.data.length) return null;

  const wide = options.folded.length > 0;
  const byName = dataset.group === "activity";
  const metric = byName ? "messages" : wide && choice ? choice : options.y;
  const Plot = points.ordered ? Timeline : Ranking;
  return (
    <section className="srv-box">
      <div className="srv-row srv-wrap">
        <h2>
          {title(metric, locale)} · {title(options.x, locale)}
        </h2>
        {!!options.values.length && (
          <label className="srv-series">
            {byName
              ? L("Участник", "Participant")
              : wide
                ? L("Мера", "Metric")
                : title(options.series!, locale)}
            <select value={index} onChange={(event) => setSelected(Number(event.target.value))}>
              {options.canSum && <option value="-1">{L("Все", "All")}</option>}
              {options.values.map((key, i) => (
                <option value={i} key={key}>
                  {wide ? columnTitle(dataset, key, locale) : display(key, options.series!, locale)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <Plot key={index} points={points.data} metric={metric} axis={options.x} />
    </section>
  );
}
