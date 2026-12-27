import { useEffect, useState, useMemo } from "react";
import { ArrowRight, ArrowLeftRight, ChevronDown } from "lucide-react";
import { useFormat, Empty, Panel, Avatar, initials } from "../../shared/ui";
import { useStudio, useStudy } from "./studioContext";
import { Loading } from "./Transcript";
import { ChartCursor, MonthAxis, monthName } from "../../shared/timeline";
import { Playback } from "./Playback";
import { placeNetwork } from "./network";

function Partner({
  id,
  options,
  change,
  label,
}: {
  id: string;
  options: { id: string; name: string }[];
  change: (v: string) => void;
  label: string;
}) {
  return (
    <label className="partner">
      <Avatar
        name={options.find((x) => x.id === id)?.name || ""}
        index={options.findIndex((x) => x.id === id)}
      />
      <select aria-label={label} value={id} onChange={(e) => change(e.target.value)}>
        {options.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      <ChevronDown size={15} />
    </label>
  );
}

export function Duet() {
  const {
      archive: { report },
      selection,
      inspect,
    } = useStudio(),
    { L, num, pct, duration, locale } = useFormat();
  const options = selection.info.people;
  const initial = report?.people.slice(0, 2) || [];
  const [ids, pick] = useState([
    initial[0]?.id || options[0]?.id,
    initial[1]?.id || options.find((p) => p.id !== (initial[0]?.id || options[0]?.id))?.id || "",
  ]);
  const [monthField, metric] = useState<"starts" | "counts" | "questions" | "replies" | "voice">("counts");
  const [position, select] = useState(-1);
  const data = useStudy("duet", { a: ids[0], b: ids[1] }, options.length > 1);
  if (options.length < 2)
    return (
      <Empty>
        {L("Для сравнения нужны сообщения хотя бы двух человек.", "A comparison needs two authors.")}
      </Empty>
    );
  if (!data) return <Loading />;
  const [a, b] = data.people;
  const maxHourly = Math.max(...a.hours, ...b.hours, 1);
  const maxMonthly = Math.max(1, ...data.months.map((m) => m[monthField][0] + m[monthField][1]));
  const rows: [string, string, string][] = [
    [L("Сообщения", "Messages"), num(a.total), num(b.total)],
    [L("Начали разговор", "Starts"), num(a.starts), num(b.starts)],
    [L("После суток тишины", "After a day away"), num(a.revivals), num(b.revivals)],
    [L("Ответы друг другу", "Direct replies"), num(a.replies), num(b.replies)],
    [L("Медиана ответа", "Median reply"), duration(a.median), duration(b.median)],
    [
      L("Слов в сообщении", "Words per post"),
      ...([a, b].map((p) => (p.total ? num(Math.round((p.words / p.total) * 10) / 10) : "—")) as [
        string,
        string,
      ]),
    ],
    [L("Вопросы", "Questions"), num(a.questions), num(b.questions)],
    [L("Доброе утро", "Good morning"), num(a.goodMorning), num(b.goodMorning)],
    [L("Спокойной ночи", "Good night"), num(a.goodNight), num(b.goodNight)],
    [L("Сердечки", "Hearts"), num(a.hearts), num(b.hearts)],
    [L("Максимум подряд", "Longest run"), num(a.maxBurst), num(b.maxBurst)],
    [L("Голосовые", "Voice notes"), num(a.voice), num(b.voice)],
    [
      L("Время в голосовых", "Voice duration"),
      a.known ? duration(a.seconds) : "—",
      b.known ? duration(b.seconds) : "—",
    ],
  ];
  const names = ids.map((id) => options.find((o) => o.id === id)?.name || "");
  const set = (i: number, id: string) => {
    pick(id === ids[1 - i] ? [ids[1], ids[0]] : ids.map((x, j) => (j === i ? id : x)));
    select(-1);
  };
  const selected = data.months[position] || data.months[data.months.length - 1];
  return (
    <>
      <div className="duo-layout">
        <Panel title={L("Два участника", "Two participants")} className="pair-panel">
          <div className="duo-picker">
            <Partner
              id={ids[0]}
              label={L("Первый участник", "First participant")}
              options={options}
              change={(id) => set(0, id)}
            />
            <button
              className="icon-button"
              aria-label={L("Поменять местами", "Swap participants")}
              onClick={() => pick([ids[1], ids[0]])}
            >
              <ArrowLeftRight />
            </button>
            <Partner
              id={ids[1]}
              label={L("Второй участник", "Second participant")}
              options={options}
              change={(id) => set(1, id)}
            />
          </div>
          <dl className="duo-list">
            {rows.map(([label, x, y]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{x}</dd>
                <dd>{y}</dd>
              </div>
            ))}
          </dl>
          <details className="explain">
            <summary>{L("Как считаем", "How it works")}</summary>
            <p>
              {L(
                "Берём всю историю этих двоих. Разговор начинается после часа тишины. Для скорости учитываем только прямые ответы друг другу. Длительность суммируем по записям с известной длиной. Вопросы считаем по знаку вопроса.",
                "We use their full history. An hour of inactivity starts a new conversation. Reply times require an explicit reply to the other person. Only known durations count. Questions need a question mark.",
              )}
            </p>
          </details>
        </Panel>
        <div className="stack">
          <Panel
            title={L("По месяцам", "By month")}
            action={
              <select
                className="field"
                value={monthField}
                aria-label={L("Показатель", "Metric")}
                onChange={(e) => metric(e.target.value as typeof monthField)}
              >
                <option value="counts">{L("Сообщения", "Messages")}</option>
                <option value="starts">{L("Инициатива", "Starts")}</option>
                <option value="questions">{L("Вопросы", "Questions")}</option>
                <option value="replies">{L("Ответы", "Replies")}</option>
                <option value="voice">{L("Голосовые", "Voice notes")}</option>
              </select>
            }
          >
            <div className="dual-legend">
              {names.map((name, i) => (
                <span key={i} className={i ? "second" : ""}>
                  {name}
                </span>
              ))}
            </div>
            <div className="monthly-bars" style={{ gap: Math.min(5, 84 / data.months.length) + "px" }}>
              {data.months.map((m) => (
                <span key={m.month} data-active={m === selected} aria-hidden="true">
                  {[1, 0].map((j) => (
                    <i key={j} style={{ height: (m[monthField][j] / maxMonthly) * 100 + "%" }} />
                  ))}
                </span>
              ))}
              <ChartCursor
                labels={data.months.map(
                  (m) => monthName(m.month, locale === "ru") + " · " + m[monthField].map(num).join(" / "),
                )}
                index={data.months.indexOf(selected)}
                change={select}
              />
            </div>
            <MonthAxis months={data.months.map((m) => m.month)} />
            {selected && (
              <div className="metric-caption">
                <span>{monthName(selected.month, locale === "ru")}</span>
                <strong>{selected[monthField].map(num).join(" / ")}</strong>
              </div>
            )}
          </Panel>
          <Panel title={L("Время общения", "When you talk")}>
            <div className="duo-hours">
              {[a, b].map((p, i) => (
                <div key={i}>
                  {p.hours.map((val, h) => (
                    <i
                      key={h}
                      title={h + ":00 · " + num(val)}
                      style={{ height: (100 * val) / maxHourly + "%" }}
                    />
                  ))}
                </div>
              ))}
            </div>
            <div className="axis-labels">
              {["00", "04", "08", "12", "16", "20"].map((n) => (
                <span key={n}>{n}</span>
              ))}
            </div>
            <p className="under">
              {L("Дней, когда писали оба", "Days both were active")} <b>{num(data.jointDays)}</b>
            </p>
            {data.overlap !== null && (
              <details className="explain">
                <summary>
                  {L("Совпадение по часам", "Hourly overlap")} · {pct(data.overlap)}
                </summary>
                <p>
                  {L(
                    "Сравниваем доли сообщений за каждый час суток. Чем похожее распределение, тем выше процент.",
                    "For each hour, we take the smaller share of each person's daily activity, then add the 24 values.",
                  )}
                </p>
              </details>
            )}
            {data.breakId && (
              <button className="go" onClick={() => inspect(data.breakId)}>
                {L("После паузы в ", "After a break of ")}
                {num(Math.floor(data.longest / 86400000))} {L("дн.", "days")} <ArrowRight size={14} />
              </button>
            )}
          </Panel>
        </div>
      </div>
      {data.people.some((p) => p.terms.length > 0) && (
        <Panel className="below" title={L("Характерные слова", "Distinctive words")}>
          <div className="signatures">
            {data.people.map((p, i) => (
              <div key={i}>
                <b>{names[i]}</b>
                <p>{p.terms.map((t) => t.label).join(" · ") || "—"}</p>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </>
  );
}

function shortName(name: string, length: number) {
  const first = Array.from(name.split(/\s+/)[0]);
  return first.length <= length ? first.join("") : first.slice(0, length - 1).join("") + "…";
}
export function Network() {
  const { L, num, locale } = useFormat(),
    { selection, inspect } = useStudio();
  const [focused, pick] = useState<string>(),
    [frame, setFrame] = useState(-1);
  const [small, narrow] = useState(() => window.innerWidth < 1010);
  useEffect(() => {
    const resize = () => narrow(window.innerWidth < 1010);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const [hover, highlight] = useState<string>();
  const data = useStudy("connections", { focus: focused, limit: small ? 12 : 18 });
  const graph = useMemo(
    () => data && placeNetwork(data.nodes, data.edges, small, focused),
    [data, small, focused],
  );
  if (!data || !graph) return <Loading />;
  if (!data.edges.length && !focused)
    return (
      <Empty>
        {L(
          "Для карты нужен хотя бы один прямой ответ другому участнику.",
          "A map needs at least one direct reply to another person.",
        )}
      </Empty>
    );
  const { nodes, edges, frames } = data;
  const { pts, index, w, h } = graph;
  const cursor = frame < 0 ? frames.length - 1 : Math.min(frames.length - 1, frame);
  const counts = nodes.map(() => 0),
    totals = edges.map(() => 0);
  for (let i = 0; i <= cursor; i++) {
    frames[i].counts.forEach((n, j) => (counts[j] += n));
    for (const [j, n] of frames[i].edges) totals[j] += n;
  }
  const max = Math.max(...totals, 1);
  const name = (id: string) => nodes[index.get(id)!]?.name || "";
  const displayed = edges
    .map((e, i) => ({ ...e, count: totals[i] }))
    .filter((e) => e.count && (!focused || e.from === focused || e.to === focused))
    .sort((a, b) => b.count - a.count);
  // Show enough links to represent the strongest relationship of each person.
  const visible = focused
    ? displayed
    : displayed.filter(
        (e, i) =>
          e.example === hover ||
          i < Math.min(16, nodes.length + 2) ||
          displayed.find((link) => link.from === e.from) === e,
      );
  const nodeTone = (group: number) =>
    graph.communities.length > 1 ? ["var(--h2)", "var(--h1)", "var(--h3)"][group % 3] : "var(--h1)";
  const groups = graph.communities.map((group) => group.map((i) => nodes[i].name));
  const set = (id?: string) => {
    highlight(undefined);
    pick(id === focused ? undefined : id);
  };

  return (
    <div className="network-layout">
      <Panel
        title={L("Кто кому отвечает", "Who replies to whom")}
        className="map-panel"
        action={
          focused ? (
            <button className="go" onClick={() => pick(undefined)}>
              {L("Все связи", "All replies")}
            </button>
          ) : undefined
        }
      >
        <svg
          className="network"
          viewBox={"0 0 " + w + " " + h}
          role="group"
          aria-label={L("Направления ответов", "Reply directions")}
        >
          <defs>
            <marker
              id="reply-arrow"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="10"
              markerHeight="10"
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <path d="M0 0 10 5 0 10z" fill="var(--accent)" />
            </marker>
          </defs>
          {visible
            .slice()
            .reverse()
            .map((e) => {
              const a = pts[index.get(e.from)!],
                b = pts[index.get(e.to)!];
              const d = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
                dx = (b.x - a.x) / d,
                dy = (b.y - a.y) / d;
              const selected = hover === e.example,
                faded = !!hover && !selected;
              const bend = Math.min(30, d * 0.1);
              const c = { x: (a.x + b.x) / 2 - dy * bend, y: (a.y + b.y) / 2 + dx * bend };
              const tip = (p: typeof a) => {
                const r = (p.r + 6) / Math.max(1, Math.hypot(c.x - p.x, c.y - p.y));
                return [p.x + (c.x - p.x) * r, p.y + (c.y - p.y) * r].join(" ");
              };
              return (
                <path
                  d={"M" + tip(a) + " Q" + c.x + " " + c.y + " " + tip(b)}
                  stroke="var(--accent)"
                  fill="none"
                  strokeWidth={selected ? 4 : 0.7 + 2.5 * Math.sqrt(e.count / max)}
                  key={e.example}
                  opacity={faded ? 0.12 : selected ? 1 : 0.205 + 0.53 * Math.sqrt(e.count / max)}
                  markerEnd="url(#reply-arrow)"
                >
                  <title>{name(e.from) + " → " + name(e.to) + " · " + num(e.count)}</title>
                </path>
              );
            })}
          {nodes.map((node, i) => {
            const p = pts[i],
              selected = node.id === focused;
            const related =
              !focused || selected || visible.some((e) => node.id === e.from || node.id === e.to);
            return (
              <g
                className="map-user"
                key={node.id}
                role="button"
                aria-pressed={selected}
                tabIndex={0}
                aria-label={
                  (p.hub && !graph.dense ? "" : initials(node.name) + " ") +
                  node.name +
                  " · " +
                  num(counts[i]) +
                  L(" сообщ.", " messages")
                }
                onClick={() => set(node.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    set(node.id);
                  }
                }}
                transform={"translate(" + p.x + " " + p.y + ")"}
                opacity={!counts[i] ? 0.15 : related ? 1 : 0.32}
              >
                <title>{node.name + " · " + num(counts[i])}</title>
                <circle
                  r={p.r}
                  fill={selected || p.hub ? "var(--accent-ink)" : nodeTone(p.group)}
                  stroke="var(--surface)"
                  strokeWidth="2"
                />
                <text
                  textAnchor="middle"
                  y="5"
                  fontWeight="600"
                  fontSize={p.hub ? (small ? 11 : 13) : small ? 12 : 14}
                  aria-hidden="true"
                  fill={selected || p.hub ? "var(--surface)" : "var(--ink)"}
                >
                  {p.hub && !graph.dense ? shortName(node.name, small ? 5 : 7) : initials(node.name) + " "}
                </text>
                {!graph.dense && !p.hub && (
                  <text
                    textAnchor="middle"
                    aria-hidden="true"
                    y={p.labelBelow ? p.r + 18 : -p.r - 9}
                    fontWeight="550"
                    fontSize={small ? 13 : 15}
                    stroke="var(--surface)"
                    strokeWidth="5"
                    paintOrder="stroke"
                    fill="var(--ink)"
                  >
                    {shortName(node.name, small ? 7 : 12)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <Playback
          label={L("Связи к концу месяца", "Replies through month")}
          values={frames.map((f) => monthName(f.month, locale === "ru"))}
          at={cursor}
          onChange={setFrame}
        />
        <details className="explain">
          <summary>
            {L("Как читать карту", "Reading the map")} · {num(nodes.length)} {L("из", "of")} {num(data.total)}
          </summary>
          <p>
            {L(
              "Сначала видны самые частые связи. Стрелка направлена к тому, кому ответили. Чем она толще, тем больше ответов. Размер круга зависит от числа сообщений за всё время. Нажмите на участника, чтобы увидеть его связи.",
              "The strongest links are visible first. Arrows point to the recipient. Thicker lines mean more replies. Circle size reflects all-time message volume. Select someone for a closer look.",
            )}
          </p>
          {groups.length > 1 && (
            <>
              <p>
                {L(
                  "В этих группах люди чаще отвечали друг другу, чем можно ожидать по их общей активности.",
                  "These groups exchanged more replies than their overall activity would predict.",
                )}
              </p>
              {groups.map((group, i) => (
                <p key={i}>{group.join(", ")}</p>
              ))}
            </>
          )}
        </details>
      </Panel>
      <Panel title={L("Прямые ответы", "Direct replies")} className="edge-panel">
        <select
          className="field"
          aria-label={L("Связи участника", "Filter replies")}
          value={focused || ""}
          onChange={(e) => pick(e.target.value || undefined)}
        >
          <option value="">{L("Все участники", "All participants")}</option>
          {selection.info.people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <div className="edge-list">
          {displayed.slice(0, 50).map((e) => (
            <button
              key={e.example}
              onPointerEnter={() => highlight(e.example)}
              onPointerLeave={() => highlight(undefined)}
              onFocus={() => highlight(e.example)}
              onBlur={() => highlight(undefined)}
              onClick={() => inspect(e.example)}
            >
              <span>{name(e.from)}</span>
              <ArrowRight size={14} />
              <span>{name(e.to)}</span>
              <b>{num(e.count)}</b>
            </button>
          ))}
        </div>
        {!displayed.length && <Empty>{L("К этому месяцу ответов ещё нет.", "No replies yet.")}</Empty>}
        <p className="note">
          {L("Нажмите на строку, чтобы прочитать первый ответ.", "Choose a row to read the first reply.")}
        </p>
      </Panel>
    </div>
  );
}
