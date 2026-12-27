import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Empty, Panel, Pager, useFormat } from "../../shared/ui";
import { useStudio, useStudy } from "./studioContext";
import { Loading } from "./Transcript";
import { ChartCursor, monthName } from "../../shared/timeline";
import { Playback } from "./Playback";
import type { Data } from "./study";

type ArchiveData = Data<"account">;
type DirectoryMode = "all" | "new" | "quiet" | "again";

export function Account() {
  const { L, num, duration, kinds } = useFormat();
  const [year, choose] = useState(0),
    [self, identify] = useState<string>(),
    [mine, setMine] = useState(false);
  const [cumulative, setCumulative] = useState(true);
  const [mode, setMode] = useState<DirectoryMode>("all");
  const data = useStudy("account", { year, person: self, sentOnly: mine });
  if (!data) return <Loading />;
  return (
    <div className="stack">
      <div className="account-filter">
        <select
          className="field"
          value={year}
          aria-label={L("Год", "Year")}
          onChange={(e) => {
            choose(+e.target.value);
          }}
        >
          <option value="0">{L("Всё время", "All time")}</option>
          {data.years.map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
        <label>
          {L("Мой профиль", "My profile")}
          <select
            className="field"
            value={data.owner ?? ""}
            onChange={(e) => {
              identify(e.target.value);
              setMine(false);
            }}
          >
            <option value="">{L("Не указан", "Not set")}</option>
            {data.authors.map((a) => (
              <option value={a.id} key={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        {data.owner && (
          <label className="check-row">
            <input
              type="checkbox"
              checked={mine}
              onChange={(e) => {
                setMine(e.target.checked);
              }}
            />
            {L("Только мои сообщения", "My messages only")}
          </label>
        )}
      </div>
      {data.multipleOwners && !data.owner && (
        <p className="note">
          {L(
            "В файлах разные аккаунты. Выберите свой профиль, чтобы посчитать отправленные сообщения.",
            "Several account owners were found. Choose your profile to count sent messages.",
          )}
        </p>
      )}
      <dl className="stats account-stats overview-stats">
        {[
          [L("Сообщения", "Messages"), data.total],
          [L("Чаты", "Chats"), data.chats.length],
          [data.owner ? L("Собеседники", "Other authors") : L("Авторы", "Authors"), data.people],
          [L("Активные дни", "Active days"), data.days],
          [L("Голосовые", "Voice time"), data.known ? duration(data.seconds) : "—"],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{typeof value === "number" ? num(value) : value}</dd>
          </div>
        ))}
      </dl>
      <div className="archive-grid">
        <ArchiveTimeline data={data} cumulative={cumulative} setCumulative={setCumulative} />
        <ConversationDirectory data={data} mode={mode} setMode={setMode} />
        <Panel title={L("Что отправляли", "What was shared")}>
          <div className="mini-stats">
            {Object.entries(data.media).map(([key, n]) => (
              <div key={key}>
                <span>{kinds[key as keyof typeof kinds]}</span>
                <b>{num(n)}</b>
              </div>
            ))}
          </div>
          <details className="explain">
            <summary>{L("Частые слова", "Common words")}</summary>
            <div className="mini-stats">
              {data.terms.map((t) => (
                <div key={t.label}>
                  <span>{t.label}</span>
                  <b>{num(t.count)}</b>
                </div>
              ))}
            </div>
          </details>
          {data.domains.length > 0 && (
            <details className="explain">
              <summary>{L("Ссылки на сайты", "Sites shared")}</summary>
              <div className="mini-stats">
                {data.domains.map((t) => (
                  <div key={t.label}>
                    <span>{t.label}</span>
                    <b>{num(t.count)}</b>
                  </div>
                ))}
              </div>
            </details>
          )}
        </Panel>
      </div>
    </div>
  );
}

function ArchiveTimeline({
  data,
  cumulative,
  setCumulative,
}: {
  data: ArchiveData;
  cumulative: boolean;
  setCumulative: (v: boolean) => void;
}) {
  const { L, num, locale } = useFormat();
  const [at, move] = useState(-1);
  const { frames } = data;
  const idx = at < 0 ? frames.length - 1 : Math.min(at, frames.length - 1);
  const ranks = (cumulative ? frames[idx]?.ranks : frames[idx]?.leaders) || [];
  const frameLabels = frames.map((f) => monthName(f.month, locale === "ru"));
  const maximum = Math.max(1, ...frames.map((x) => x.count));
  const topRank = Math.max(1, ...ranks.map((x) => x.count));
  return (
    <>
      <Panel
        title={L("Круг общения", "People over time")}
        action={
          <select
            className="field"
            value={cumulative ? "sum" : "month"}
            aria-label={L("Рейтинг", "Ranking")}
            onChange={(e) => setCumulative(e.target.value === "sum")}
          >
            <option value="sum">{L("Накопительно", "Cumulative")}</option>
            <option value="month">{L("За месяц", "By month")}</option>
          </select>
        }
      >
        <div className="race" style={{ height: Math.max(3, Math.min(8, data.people)) * 40 }}>
          {ranks.map((a, i) => (
            <div className="racer" key={a.id} style={{ transform: "translateY(" + i * 40 + "px)" }}>
              <span>{a.name}</span>
              <div>
                <i style={{ width: (a.count / topRank) * 100 + "%" }} />
              </div>
              <b>{num(a.count)}</b>
            </div>
          ))}
          {!ranks.length && (
            <p className="muted">{L("В этом месяце собеседников нет.", "No other authors this month.")}</p>
          )}
        </div>
        <Playback values={frameLabels} at={idx} onChange={move} label={L("Месяц", "Month")} />
        <details className="explain">
          <summary>{L("Кого учитываем", "Counting people")}</summary>
          <p>
            {L(
              "В личном чате с указанным профилем учитываем обе стороны диалога. В группах считаем сообщения каждого собеседника. Фильтр «Только мои» влияет на статистику сообщений, но не на этот рейтинг.",
              "In a direct chat with a known profile, both sides count towards the other participant. Groups count posts by author. The personal filter affects message statistics, not this ranking.",
            )}
          </p>
        </details>
      </Panel>
      <Panel title={L("Общение по месяцам", "Activity by month")} className="monthly-summary">
        <div className="account-bars" style={{ gap: Math.min(3, 90 / frames.length) + "px" }}>
          {frames.map((m, i) => (
            <span key={m.month} data-active={idx === i} aria-hidden="true">
              <i style={{ height: (m.count ? Math.max(1, (m.count / maximum) * 100) : 0) + "%" }} />
            </span>
          ))}
          <ChartCursor
            labels={frames.map((m, i) => frameLabels[i] + " · " + num(m.count))}
            index={idx}
            change={move}
          />
        </div>
        <div className="date-ends">
          <span>{frameLabels[0]}</span>
          <span>{frames.length > 1 ? frameLabels[frames.length - 1] : ""}</span>
        </div>
        {frames[idx] && (
          <>
            <h3>{frameLabels[idx]}</h3>
            <p>
              {L("Сообщений", "Messages")} <b>{num(frames[idx].count)}</b> · {L("Новых чатов", "New chats")}{" "}
              <b>{num(frames[idx].created)}</b>
            </p>
            <div className="small-hours">
              {frames[idx].hours.map((n, h) => (
                <i
                  key={h}
                  style={{ height: (n / Math.max(...frames[idx].hours, 1)) * 100 + "%" }}
                  title={h + ":00 · " + num(n)}
                />
              ))}
            </div>
            <div className="axis-labels">
              {["00", "04", "08", "12", "16", "20"].map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
          </>
        )}
      </Panel>
    </>
  );
}

function ConversationDirectory({
  data,
  mode,
  setMode,
}: {
  data: ArchiveData;
  mode: DirectoryMode;
  setMode: (v: DirectoryMode) => void;
}) {
  const { L, num, date } = useFormat();
  const { archive, go, selection } = useStudio();
  const [offset, page] = useState(0);
  const open = (i: number) => {
    if (i !== selection.info.index) archive.load(undefined, i);
    go("overview");
  };
  const visible =
    mode === "quiet"
      ? data.inactive.map((p) => ({
          key: p.id,
          name: p.name,
          index: p.chat,
          detail: date(p.last, true),
          count: p.count,
        }))
      : mode === "again"
        ? data.resumed.map((p) => ({
            key: p.id,
            name: p.name,
            index: p.chat,
            detail: date(p.resume!, true),
            count: Math.floor(p.gap / 86400000),
          }))
        : data.chats
            .filter((c) => mode === "all" || c.new)
            .map((c) => ({
              name: c.name,
              key: c.index,
              index: c.index,
              detail: date(c.from, true) + " – " + date(c.to, true),
              count: c.count,
            }));
  return (
    <Panel
      title={L("Переписки", "Conversations")}
      action={
        <select
          className="field"
          value={mode}
          aria-label={L("Какие чаты", "Conversation filter")}
          onChange={(e) => {
            setMode(e.target.value as DirectoryMode);
            page(0);
          }}
        >
          <option value="all">{L("Все чаты", "All chats")}</option>
          <option value="new">{L("Новые за период", "New in period")}</option>
          <option value="quiet">{L("Без активности", "Inactive")}</option>
          <option value="again">{L("После паузы", "Resumed")}</option>
        </select>
      }
    >
      {mode === "quiet" && (
        <p className="note">
          {L(
            "Собеседники, которые не писали в последние 90 дней выбранного периода. Отсчёт от последнего сообщения в этом периоде.",
            "People last active at least 90 days before the final message in this period.",
          )}
        </p>
      )}
      {mode === "again" && (
        <p className="note">
          {L(
            "Перерывы в личных чатах от 30 дней. Справа длина паузы в днях.",
            "Direct conversations after at least 30 days apart. Figures show days away.",
          )}
        </p>
      )}
      <div className="directory">
        {visible.slice(offset, offset + 6).map((c) => (
          <button key={c.key} onClick={() => open(c.index)}>
            <span>
              <strong>{c.name}</strong>
              <small>{c.detail}</small>
            </span>
            <b>{num(c.count)}</b>
            <ArrowRight size={14} />
          </button>
        ))}
        {!visible.length && <Empty>{L("Нет подходящих переписок.", "No matching conversations.")}</Empty>}
      </div>
      <Pager total={visible.length} limit={6} offset={offset} onChange={page} />
    </Panel>
  );
}

export function Rooms() {
  const { selection } = useStudio(),
    { L, num, duration, date } = useFormat();
  const chats = selection.info.chats.map((c, i) => ({ ...c, i })).filter((c) => c.count > 0);
  const [left, a] = useState(selection.info.index),
    [right, b] = useState(chats.find((c) => c.i !== left)?.i);
  const data = useStudy("compareChats", { left, right: right ?? 0 }, right !== undefined);
  if (chats.length < 2)
    return (
      <Empty>
        {L(
          "В архиве только один чат. Через «Открыть чат» можно выбрать сразу несколько JSON или весь экспорт аккаунта.",
          "Choose two or more JSON files together in Open chat, or select an account export.",
        )}
      </Empty>
    );
  if (!data) return <Loading />;
  const rows = [
    [L("Сообщения", "Messages"), ...data.map((c) => num(c.count))],
    [L("Участники", "Participants"), ...data.map((c) => num(c.people))],
    [L("Начало", "First day"), ...data.map((c) => date(c.first, true))],
    [L("Последний день", "Last day"), ...data.map((c) => date(c.last, true))],
    [L("Активные дни", "Active days"), ...data.map((c) => num(c.days))],
    [
      L("За активный день", "Per active day"),
      ...data.map((c) => num(Math.round((c.count / c.days) * 10) / 10)),
    ],
    [L("Слова", "Words"), ...data.map((c) => num(c.words))],
    [L("Прямые ответы", "Replies"), ...data.map((c) => num(c.replies))],
    [L("Вложения", "Attachments"), ...data.map((c) => num(c.media))],
    [L("Голосовые", "Voice time"), ...data.map((c) => duration(c.voice))],
    [L("Реакции", "Reactions"), ...data.map((c) => num(c.reactions))],
  ];
  return (
    <section className="panel room-panel">
      <div className="room-pair">
        {[left, right].map((value, k) => (
          <select
            aria-label={k ? L("Второй чат", "Second chat") : L("Первый чат", "First chat")}
            key={k}
            className="field"
            value={value}
            onChange={(e) => (k ? b : a)(+e.target.value)}
          >
            {chats.map((c) => (
              <option key={c.i} value={c.i} disabled={c.i === (k ? left : right)}>
                {c.name}
              </option>
            ))}
          </select>
        ))}
      </div>
      <dl className="duo-list">
        {rows.map(([label, l, r]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{l}</dd>
            <dd>{r}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
