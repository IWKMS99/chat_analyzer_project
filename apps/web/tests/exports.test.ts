import { describe, it, expect } from "vitest";
import { makeCsv } from "../src/download";
import { ticks, timeline } from "../src/features/local/series";

describe("calendar charts", () => {
  const days = [
    { day: "2024-02-29", count: 120 },
    { day: "2024-03-02", count: 5 },
    { day: "2024-03-04", count: 2 },
  ];
  it("renders quiet dates between messages", () => {
    expect(timeline(days, "2024-02-29", "2024-03-04", "day").map((d) => d.count)).toEqual([120, 0, 5, 0, 2]);
  });
  it("keeps partial weeks and months inside inclusive bounds", () => {
    expect(timeline(days, "2024-02-29", "2024-03-04", "week")).toEqual([
      { from: "2024-02-29", to: "2024-03-03", count: 125 },
      { from: "2024-03-04", to: "2024-03-04", count: 2 },
    ]);
    expect(timeline(days, "2024-02-29", "2024-03-04", "month").map((d) => d.count)).toEqual([120, 7]);
  });
  it("keeps a single day even when the next year is outside ISO four digit years", () => {
    expect(timeline([], "9999-12-31", "9999-12-31", "day")).toHaveLength(1);
  });
  it("uses integer tick marks above the highest count", () => {
    for (const n of [1, 3, 40, 120, 999, 20957, 328000]) {
      const values = ticks(n);
      expect(values.at(-1)).toBeGreaterThan(n);
      expect(values[0]).toBe(0);
      expect(values.every((v) => Number.isInteger(v))).toBe(true);
    }
  });
});
describe("spreadsheet export", () => {
  it("preserves quotes, commas, Cyrillic, newlines and numeric negatives", () => {
    expect(
      makeCsv([
        ["Имя", "число"],
        ['One, "two"\nthree', -4],
      ]),
    ).toBe('\uFEFF"Имя","число"\r\n"One, ""two""\nthree","-4"');
  });
  it("escapes formula-like participant names and header values", () => {
    expect(makeCsv([["=1+1", " +1", "@here", "\t-x"]])).toBe('\uFEFF"\'=1+1","\' +1","\'@here","\'\t-x"');
  });
});
