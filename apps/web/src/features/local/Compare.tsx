import { useEffect, useState } from "react";
import type { Archive } from "./useArchive";
import type { Filters, Report } from "./engine";
import { Panel, Empty, dayCount, shiftDay, useFormat } from "../../shared/ui";

export function Compare({
  filters,
  from,
  to,
  send,
}: {
  filters: Filters;
  from: string;
  to: string;
  send: Archive["send"];
}) {
  const { num, range, L } = useFormat();
  const days = dayCount(from, to);
  const [pivot, choose] = useState(shiftDay(from, Math.floor(days / 2)));
  const [pair, save] = useState<Report[]>([]);
  useEffect(() => {
    if (days < 2 || pivot <= from || pivot > to) return;
    save([]);
    const results: Report[] = [];
    const cancel = [
      { from, to: shiftDay(pivot, -1) },
      { from: pivot, to },
    ].map((bounds, i) =>
      send({ type: "report", filters: { ...filters, ...bounds } }, (res) => {
        if (res.type !== "report") return;
        results[i] = res.report;
        if (results[0] && results[1]) save(results);
      }),
    );
    return () => cancel.forEach((fn) => fn?.());
  }, [from, to, days, filters, pivot, send]);
  if (days < 2)
    return <Empty>{L("Для сравнения выберите хотя бы два дня.", "Select at least two days.")}</Empty>;
  const n = dayCount(pivot, to);
  const values = pair.map((r, i) => [
    r.total,
    Math.round((10 * r.total) / (i ? n : days - n)) / 10,
    r.people.length,
    r.daily.length,
    r.words,
    r.reactions,
    r.replies,
    r.medianSec,
  ]);
  const titles = [
    L("Сообщения", "Messages"),
    L("В день", "Per day"),
    L("Авторы", "Authors"),
    L("Активные дни", "Active days"),
    L("Слова", "Words"),
    L("Реакции", "Reactions"),
    L("Ответы", "Replies"),
    L("Время ответа", "Median reply time"),
  ];
  return (
    <Panel title={L("Два периода", "Two periods")} className="compare">
      <label>
        {L("Начало второго периода", "Second period begins")}
        <input
          type="date"
          min={shiftDay(from, 1)}
          max={to}
          value={pivot}
          onChange={(e) => {
            if (e.target.validity.valid && e.target.value) choose(e.target.value);
          }}
        />
      </label>
      <div className="compare-key">
        <p>
          <i />
          {range(from, shiftDay(pivot, -1))} · {days - n} {L("дн.", "days")}
        </p>
        <p>
          <i />
          {range(pivot, to)} · {n} {L("дн.", "days")}
        </p>
      </div>
      {pair.length === 2 ? (
        titles.map((label, i) => {
          const [a, b] = values.map((v) => v[i]);
          const diff = a === null || b === null ? null : Math.round((b - a) * 1000) / 1000;
          const format = (v: number | null) => (v === null ? "—" : i === 7 ? num(v) + L(" с", " s") : num(v));
          return (
            <div className="compare-line" key={label}>
              <span>{label}</span>
              <div>
                {[a, b].map((v, j) => (
                  <p key={j}>
                    <i style={{ width: ((v ?? 0) * 100) / Math.max(a ?? 0, b ?? 0, 1) + "%" }} />
                    <b>{format(v)}</b>
                  </p>
                ))}
              </div>
              <strong>
                {diff === null ? "—" : (diff > 0 ? "+" : diff < 0 ? "−" : "") + format(Math.abs(diff))}
              </strong>
            </div>
          );
        })
      ) : (
        <p role="status">{L("Сравниваем…", "Comparing…")}</p>
      )}
      <p className="note">
        {L(
          "Справа показана разница между вторым и первым периодом. Если периоды разной длины, сравните число сообщений в день.",
          "The last column shows the second period minus the first. Compare daily averages for periods of different lengths.",
        )}
      </p>
    </Panel>
  );
}
