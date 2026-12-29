import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import type { Archive } from "./useArchive";
import type { Filters, Info } from "./engine";
import type { Change, Comparison, Periods } from "./changes";
import type { Drill } from "./Charts";
import { Panel, Empty, dayCount, shiftDay, useFormat } from "../../shared/ui";

type Props = {
  filters: Filters;
  info: Info;
  from: string;
  to: string;
  send: Archive["send"];
  drill: Drill;
};

function Totals({ before, after }: Comparison) {
  const { num, L } = useFormat();
  const titles: Record<keyof typeof before, string> = {
    messages: L("Сообщения", "Messages"),
    daily: L("Сообщений в день", "Messages per day"),
    people: L("Авторы", "Authors"),
    active: L("Активные дни", "Active days"),
    words: L("Слова", "Words"),
    reactions: L("Реакции", "Reactions"),
    replies: L("Ответы", "Replies"),
    median: L("Медиана ответа", "Median reply time"),
  };
  return (
    <Panel title={L("Показатели", "Metrics")} className="compare">
      {(Object.keys(titles) as (keyof typeof before)[]).map((key) => {
        const a = before[key],
          b = after[key];
        const diff = a === null || b === null ? null : b - a;
        const format = (v: number | null) =>
          v === null
            ? "—"
            : num(key === "daily" ? Math.round(v * 100) / 100 : v) + (key === "median" ? L(" с", " s") : "");
        return (
          <div className="compare-line" key={key}>
            <span>{titles[key]}</span>
            <div>
              {[a, b].map((v, i) => (
                <p key={i}>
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
      })}
    </Panel>
  );
}

function Changes({
  result,
  info,
  dates,
  drill,
}: {
  result: Comparison;
  info: Info;
  dates: Periods;
  drill: Drill;
}) {
  const { num, L } = useFormat();
  const [view, set] = useState<"authors" | "terms">("terms");
  const words = view === "terms";
  const format = (v: number) =>
    Math.abs(v) > 0 && Math.abs(v) < 0.01 ? "<" + num(0.01) : num(Math.round(v * 100) / 100);
  function change({ key, delta, before, after }: Change) {
    const person = words ? undefined : info.people.find((p) => p.id === key);
    const name = person?.name ?? key;
    const period =
      delta > 0 ? { from: dates.pivot, to: dates.to } : { from: dates.from, to: shiftDay(dates.pivot, -1) };
    return (
      <button key={key} onClick={() => drill({ ...period, ...(words ? { word: key } : { person: key }) })}>
        <span dir="auto" title={person ? name + " · " + key : key}>
          {name}
        </span>
        <span>
          {format(before)} → {format(after)}
        </span>
        <strong className={delta > 0 ? "rise" : ""}>
          {delta > 0 ? "+" : "−"}
          {format(Math.abs(delta))}
        </strong>
        <ChevronRight size={15} />
      </button>
    );
  }
  const { up, down } = result[view];
  return (
    <Panel
      title={L("Что изменилось", "What changed")}
      className="changes"
      action={
        <select
          className="field"
          aria-label={L("Что сравнить", "Compare")}
          value={view}
          onChange={(e) => set(e.target.value === "authors" ? "authors" : "terms")}
        >
          <option value="terms">{L("Слова", "Words")}</option>
          <option value="authors">{L("Участники", "Authors")}</option>
        </select>
      }
    >
      {!up.length && !down.length ? (
        <Empty>
          {words && (!result.before.words || !result.after.words)
            ? L("Для сравнения нужны слова в обоих периодах", "Both periods need text")
            : L("Без изменений", "No change")}
        </Empty>
      ) : (
        <>
          <p className="changes-unit">
            {words
              ? L("Употреблений на 1 000 слов", "Uses per 1,000 words")
              : L("Сообщений в день", "Messages per day")}
          </p>
          {up.map(change)}
          {down.map(change)}
        </>
      )}
    </Panel>
  );
}

export function Compare({ filters, from, to, send, info, drill }: Props) {
  const { range, L } = useFormat();
  const days = dayCount(from, to);
  const [manual, choose] = useState("");
  const [span, setSpan] = useState(0);
  const [result, set] = useState<Comparison>();
  const start = span ? shiftDay(to, 1 - 2 * span) : from;
  const pivot = span ? shiftDay(to, 1 - span) : manual || shiftDay(start, Math.floor(days / 2));
  useEffect(() => {
    set(undefined);
    if (days < 2) return;
    return send({ type: "compare", dates: { from: start, pivot, to }, filters }, (res) => {
      if (res.type === "compare") set(res.result);
    });
  }, [send, days, filters, start, pivot, to]);
  if (days < 2)
    return <Empty>{L("Для сравнения нужны хотя бы два дня.", "Select at least two days.")}</Empty>;
  const presets = [7, 30, 90].filter((n) => days >= n * 2);
  return (
    <>
      <div className="comparison-tools">
        <div className="compare-key">
          <p>
            <i />
            {range(start, shiftDay(pivot, -1))}
          </p>
          <p>
            <i />
            {range(pivot, to)}
          </p>
        </div>
        {presets.length > 0 && (
          <select
            className="field"
            aria-label={L("Длина периодов", "Period length")}
            value={span}
            onChange={(e) => {
              choose("");
              setSpan(Number(e.target.value));
            }}
          >
            <option value="0">{L("Весь период", "Full range")}</option>
            {presets.map((n) => (
              <option key={n} value={n}>
                {L("По ", "Last two periods of ") + n + L(" дней", " days")}
              </option>
            ))}
          </select>
        )}
        {!span && (
          <label>
            {L("Второй период с", "Second period from")}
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
        )}
      </div>
      {result ? (
        <div className="comparison-grid">
          <Totals {...result} />
          <Changes info={info} dates={{ from: start, pivot, to }} drill={drill} result={result} />
        </div>
      ) : (
        <p role="status">{L("Сравниваем…", "Comparing…")}</p>
      )}
    </>
  );
}
