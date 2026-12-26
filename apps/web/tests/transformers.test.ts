import { describe, expect, it } from "vitest";
import type { ChartConfig, DashboardResponse, DashboardWidget } from "@chat-analyzer/api-contracts";
import type { Dataset, Row } from "../src/features/dashboard/model";
import { columnTitle, dateLabel, display } from "../src/features/dashboard/lib/formatters";
import { chartOptions, chartPoints, datasets, scale } from "../src/features/dashboard/lib/transformers";

function dataset(group: string, config: ChartConfig, rows: Row[], fold?: string[]): Dataset {
  const chart: DashboardWidget = {
    id: "chart",
    tab_id: group,
    type: "chart",
    title: "",
    dataset: "example_ds",
    chart_config: config,
    vega_lite_spec: fold ? { transform: [{ fold, as: ["series", "value"] }] } : null,
  };
  const response: DashboardResponse = {
    analysis_id: "test",
    metadata: {},
    summary: {},
    tabs: [],
    widgets: [{ ...chart, type: "table" }, chart],
    datasets: { example_ds: rows },
  };
  return datasets(response)[0];
}

describe("server report charts", () => {
  it("pivots sender names without changing names that look like keys", () => {
    const data = dataset(
      "activity",
      { x: "hour", y: "value", series: "series", kind: "line" },
      [
        { hour: 21, count: 3, x: 4, constructor: 1 },
        { hour: 2, count: 10, x: 0, constructor: 2 },
      ],
      ["count", "x", "constructor"],
    );
    const options = chartOptions(data)!;
    expect(columnTitle(data, "count", "ru")).toBe("count");
    expect(columnTitle(data, "hour", "ru")).toBe("Час");
    expect(chartPoints(data, options, null).data.map((point) => point.value)).toEqual([12, 8]);
    expect(chartPoints(data, options, "x").data.map((point) => point.value)).toEqual([0, 4]);
    expect(chartPoints(data, options, "constructor").data.map((point) => point.value)).toEqual([2, 1]);
    expect(data.rows[0].hour).toBe(21);
  });

  it("combines counts only for matching dates and retains calendar gaps", () => {
    const data = dataset("user", { x: "date_only", y: "count", series: "from", kind: "line" }, [
      { date_only: "2026-01-02", from: "Саша", count: 2 },
      { date_only: "2025-12-31", from: "Ира", count: 4 },
      { date_only: "2026-01-02", from: "Ира", count: 1 },
    ]);
    const options = chartOptions(data)!;
    const points = chartPoints(data, options, null).data;
    expect(points.map((point) => point.value)).toEqual([4, 3]);
    expect(points[1].position - points[0].position).toBe(2);
    expect(chartPoints(data, options, "Саша").data).toHaveLength(1);
  });

  it("keeps separate measures for mean, median and 95th percentile", () => {
    const data = dataset(
      "message",
      { x: "from", y: "value", series: "series", kind: "bar" },
      [
        { from: "A", mean: 12.1, median: 7, p95: 47 },
        { from: "B", mean: 13.4, median: 9, p95: 23 },
      ],
      ["mean", "median", "p95"],
    );
    const options = chartOptions(data)!;
    expect(options.canSum).toBe(false);
    expect(chartPoints(data, options, "p95").data.map((point) => point.value)).toEqual([47, 23]);
    expect(chartPoints(data, options, "mean").data.map((point) => point.value)).toEqual([13.4, 12.1]);
  });

  it("ranks attachment and reaction categories, preserving emoji labels", () => {
    const data = dataset("social", { x: "reaction", y: "count", kind: "bar" }, [
      { reaction: "custom_emoji", count: 4 },
      { reaction: "👍", count: 15 },
    ]);
    const points = chartPoints(data, chartOptions(data)!, null);
    expect(points.ordered).toBe(false);
    expect(points.data[0].label).toBe("👍");
    expect(display("custom_emoji", "reaction", "ru")).toBe("Свой эмодзи");
    expect(display("audio_file", "media_type", "ru")).toBe("Аудио");
  });

  it("honours the order of weekdays instead of their alphabetical order", () => {
    const data = dataset(
      "activity",
      { x: "day_of_week", y: "value", series: "series", kind: "bar" },
      [
        { day_of_week: "Sunday", a: 4 },
        { day_of_week: "Monday", a: 1 },
      ],
      ["a"],
    );
    expect(chartPoints(data, chartOptions(data)!, null).data.map((point) => point.position)).toEqual([0, 6]);
  });

  it("does not format missing values as zero or shift ISO day keys by browser time zone", () => {
    expect(display(null, "hour", "ru")).toBe("–");
    expect(display(0, "hour", "ru")).toBe("00:00");
    expect(display(0.48, "ratio", "en")).toBe("48.0%");
    expect(display("2025-12-31T00:00:00", "date_only", "en")).toBe("2025-12-31");
    expect(dateLabel("2025-12-31T22:00:00Z", "en", "Europe/Moscow")).toContain("2026");
  });

  it("keeps zero, integer and negative chart domains finite and consistent", () => {
    const values = (...data: number[]) => data.map((value, position) => ({ value, position, label: "" }));
    const countScale = scale(values(0, 9), false);
    expect(countScale.end).toBeGreaterThan(9);
    expect(countScale.ticks.every(Number.isInteger)).toBe(true);
    expect(scale(values(0, 0), false).end).toBeGreaterThan(0);
    const scoreScale = scale(values(-0.1, 0.35), false);
    expect(scoreScale.start).toBeLessThanOrEqual(-0.1);
    expect(scoreScale.end).toBeGreaterThanOrEqual(0.35);
    expect(scoreScale.ticks).toContain(0);
  });

  it("leaves table-only datasets without a fabricated chart", () => {
    expect(chartOptions({ id: "dialog_sessions_ds", group: "dialog", rows: [], columns: [] })).toBeNull();
  });
});
