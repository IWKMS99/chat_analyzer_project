import { useState } from "react";
import { ChevronLeft, RefreshCcw } from "lucide-react";
import { Panel, useFormat, isoDay } from "../../shared/ui";
import { monthEntries } from "../../shared/archive";
import { ChartCursor, monthName, MonthAxis } from "../../shared/timeline";
import type { Stored, Overview } from "./bridge";

export function ChatRange({
  room: items,
  summary,
  open,
  close,
  update,
}: {
  room: Stored[];
  summary: Overview;
  open: (from: string, to: string) => void;
  close: () => void;
  update?: () => void;
}) {
  const { L, num, locale, kinds, duration } = useFormat();
  const room = {
    name: items.length > 1 ? L("Сводка по чатам", "Chat summary") + " · " + num(items.length) : items[0].name,
    first: Math.min(...items.map((c) => c.first)),
    last: Math.max(...items.map((c) => c.last)),
    count: items.reduce((n, c) => n + c.count, 0),
  };
  const voice = items.reduce((n, c) => n + (c.seconds || 0), 0);
  const [from, start] = useState(isoDay(room.first)),
    [to, end] = useState(isoDay(room.last));
  const months = monthEntries(new Map(summary.months.map((m) => [m.month, m])), (month) => ({
    month,
    count: 0,
  })).map(([, m]) => m);
  const max = Math.max(1, ...months.map((m) => m.count));
  const last = months.findIndex((m) => m.month === to.slice(0, 7));
  const oneMonth = from.slice(0, 7) === to.slice(0, 7);
  const all = from === isoDay(room.first) && to === isoDay(room.last);
  const emptyPeriod =
    !!from &&
    !!to &&
    from <= to &&
    !months.some((m) => m.count && m.month >= from.slice(0, 7) && m.month <= to.slice(0, 7));
  const selectMonth = (i: number) => {
    const m = months[i];
    if (!m) return;
    const next = new Date(Date.UTC(+m.month.slice(0, 4), +m.month.slice(5), 0));
    start(isoDay(Math.max(room.first, Date.parse(m.month + "-01"))));
    end(isoDay(Math.min(next.getTime(), room.last)));
  };
  return (
    <div className="stack">
      <section className="panel">
        <button className="go" onClick={close}>
          <ChevronLeft size={16} />
          {L("Все чаты", "All chats")}
        </button>
        <h2>{room.name}</h2>
        <dl className="vault-summary">
          <div>
            <dt>{L("Сообщения", "Messages")}</dt>
            <dd>{num(room.count)}</dd>
          </div>
          <div>
            <dt>{L("Авторы", "Authors")}</dt>
            <dd>{num(summary.people)}</dd>
          </div>
          <div>
            <dt>{L("Активные дни", "Active days")}</dt>
            <dd>{num(summary.days)}</dd>
          </div>
          {voice > 0 && (
            <div>
              <dt>{L("Голосовые", "Voice notes")}</dt>
              <dd>{duration(voice)}</dd>
            </div>
          )}
        </dl>
        {months.length > 1 && (
          <>
            <div className="account-bars" style={{ gap: Math.min(3, 140 / months.length) + "px" }}>
              {months.map((m, i) => (
                <span
                  key={m.month}
                  aria-hidden="true"
                  data-active={
                    all ||
                    (oneMonth && last === i) ||
                    (!oneMonth && from.slice(0, 7) <= m.month && to.slice(0, 7) >= m.month)
                  }
                >
                  <i style={{ height: m.count ? Math.max(1, (m.count / max) * 100) + "%" : 0 }} />
                </span>
              ))}
              <ChartCursor
                labels={months.map((m) => monthName(m.month, locale === "ru") + " · " + num(m.count))}
                index={Math.max(0, last)}
                change={selectMonth}
              />
            </div>
            <MonthAxis months={months.map((m) => m.month)} />
          </>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            open(from, to);
          }}
        >
          <div className="date-fields">
            <label>
              {L("С", "From")}
              <input
                type="date"
                required
                min={isoDay(room.first)}
                max={to || isoDay(room.last)}
                value={from}
                onChange={(e) => start(e.target.value)}
              />
            </label>
            <label>
              {L("По", "To")}
              <input
                type="date"
                required
                min={from || isoDay(room.first)}
                max={isoDay(room.last)}
                value={to}
                onChange={(e) => end(e.target.value)}
              />
            </label>
          </div>
          <div className="actions">
            <button className="btn primary" disabled={emptyPeriod}>
              {L("Открыть период", "Open period")}
            </button>
            {!all && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  start(isoDay(room.first));
                  end(isoDay(room.last));
                }}
              >
                {L("Всё время", "All time")}
              </button>
            )}
            {update && (
              <button type="button" className="btn" onClick={update}>
                <RefreshCcw />
                {L("Дополнить выгрузкой", "Merge export")}
              </button>
            )}
          </div>
        </form>
        <p className="note">
          {emptyPeriod
            ? L(
                "В этот период сообщений нет. Выберите другие даты.",
                "No messages in this period. Choose different dates.",
              )
            : L(
                "Для подробного отчёта выберите до 128 МиБ сообщений.",
                "For a detailed report, select up to 128 MiB of messages.",
              )}
        </p>
      </section>
      <div className="archive-grid">
        <Panel title={L("Авторы за всё время", "All-time authors")}>
          <div className="mini-stats">
            {summary.top.map((p) => (
              <div key={p.person}>
                <span dir="auto">{p.name}</span>
                <b>{num(p.count)}</b>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title={L("Типы сообщений за всё время", "All-time message types")}>
          <div className="mini-stats">
            {Object.entries(summary.media)
              .sort((a, b) => b[1] - a[1])
              .map(([kind, n]) => (
                <div key={kind}>
                  <span>{kinds[kind as keyof typeof kinds]}</span>
                  <b>{num(n)}</b>
                </div>
              ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
