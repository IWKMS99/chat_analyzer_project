import type { DashboardResponse } from "@chat-analyzer/api-contracts";
import type { ChartPoint, Dataset } from "../model";

export function datasets(dashboard: DashboardResponse): Dataset[] {
  return Object.entries(dashboard.datasets).map(([id, rows]) => {
    const widgets = dashboard.widgets.filter((widget) => widget.dataset === id);
    return {
      id,
      rows,
      group: widgets[0]?.tab_id ?? id.split("_")[0],
      columns: Object.keys(rows[0] ?? {}),
      chart: widgets.find((widget) => widget.type === "chart"),
    };
  });
}

const orderedGroups: Record<string, string[]> = {
  day_of_week: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  period: ["night", "morning", "day", "evening"],
};

function position(key: string, value: string) {
  if (key === "date_only") return Date.parse(value.split("T")[0]) / 86_400_000;
  if (key === "month") {
    const [year, month] = value.split("-").map(Number);
    return year * 12 + month;
  }
  if (key === "period" || key === "day_of_week") return orderedGroups[key].indexOf(value);
  if (["hour", "response_min", "interval_sec"].includes(key)) return Number(value);
  return NaN;
}

export function chartOptions(dataset: Dataset) {
  const cfg = dataset.chart?.chart_config;
  if (!cfg) return null;
  const transforms = dataset.chart?.vega_lite_spec?.transform;
  const wide = Array.isArray(transforms) ? transforms.find((item) => Array.isArray(item?.fold)) : null;
  const folded: string[] = wide ? wide.fold : [];
  const series = cfg.series;
  const values = folded.length
    ? folded
    : series
      ? Array.from(new Set(dataset.rows.map((row) => String(row[series]))))
      : [];
  const canSum = dataset.group === "activity" || cfg.y === "count";
  return { ...cfg, folded, values, canSum };
}

export function chartPoints(
  dataset: Dataset,
  options: NonNullable<ReturnType<typeof chartOptions>>,
  choice: string | null,
) {
  const { x, y, series, folded } = options;
  // A sender can have any string as their display name. Never use it as a
  // property on a generated chart row or as a JavaScript object key.
  const points = new Map<string, ChartPoint>();
  for (const row of dataset.rows) {
    if (!folded.length && series && choice != null && String(row[series]) !== choice) continue;
    const raw = folded.length
      ? choice == null
        ? folded.reduce((sum, key) => sum + Number(row[key] ?? 0), 0)
        : row[choice]
      : row[y];
    if (typeof raw !== "number" || !Number.isFinite(raw)) continue;
    const label = String(row[x]);
    const current = points.get(label);
    if (current && options.canSum) current.value += raw;
    else points.set(label, { label, value: raw, position: position(x, label) });
  }
  const data = Array.from(points.values());
  const ordered = data.every((point) => Number.isFinite(point.position));
  data.sort((a, b) => (ordered ? a.position - b.position : b.value - a.value));
  return { ordered, data };
}

export function scale(points: ChartPoint[], ratio: boolean) {
  const min = points.reduce((v, point) => Math.min(v, point.value), 0);
  const max = points.reduce((v, point) => Math.max(v, point.value), 0);
  const integer = !ratio && points.every((point) => Number.isInteger(point.value));
  const interval = (max - min) / 4 || (ratio ? 0.25 : 1);
  const power = 10 ** Math.floor(Math.log10(interval));
  const choices = integer ? [1, 2, 3, 5, 10] : [1, 2, 2.5, 5, 10];
  const step = Math.max(integer ? 1 : 0, (choices.find((n) => n * power >= interval) ?? 10) * power);
  const start = Math.floor(min / step);
  let end = Math.ceil(max / step);
  if (end === start) end++;
  if (step * end === max && max > 0 && !ratio) end++;
  const ticks = Array.from({ length: end - start + 1 }, (_, index) => (start + index) * step);
  return { ticks, start: start * step, end: end * step };
}
