import { useMemo, useState, useEffect } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Dices, Search } from "lucide-react";
import { useFormat, isoDay, DAY, Empty, Panel, Pager, pad } from "../../shared/ui";
import type { Milestone } from "./memories";
import { useStudio, useStudy } from "./studioContext";
import { Loading, Transcript } from "./Transcript";
import { MonthAxis, monthName } from "../../shared/timeline";
import { smallText, cut, monthEntries } from "./shared";

export function CalendarView() {
  const { L, num, date, locale, weekdays } = useFormat(),
    { inspect, selection } = useStudio();
  const data = useStudy("calendar", {});
  const [week, firstWeek] = useState(false),
    [choice, pick] = useState(""),
    [random, roll] = useState<number>(),
    [offset, skip] = useState(0);
  const [now] = useState(() => new Date());
  const day =
    choice || data?.days.reduce((best, x) => (x.count > best.count ? x : best)).day || selection.info.to;
  const index = data?.days.findIndex((x) => x.day === day) ?? -1;
  const memory = useStudy("remember", { day, random, offset, week }, !!data);
  const months = useMemo(() => Array.from(new Set(data?.days.map((d) => d.day.slice(0, 7)) || [])), [data]);
  const calendar = useMemo(() => new Map((data?.days || []).map((d) => [d.day, d])), [data]);
  if (!data) return <Loading />;
  const selected = calendar.get(day)!,
    yearmonth = day.slice(0, 7),
    start = Date.parse(yearmonth + "-01"),
    position = months.indexOf(yearmonth);
  const nDays = new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7), 0)).getUTCDate(),
    leading = (new Date(start).getUTCDay() + 6) % 7;
  const onThisDay = data.days.filter(
    (item) =>
      item.day.slice(-5) === pad(now.getMonth() + 1) + "-" + pad(now.getDate()) &&
      Number(item.day.slice(0, 4)) < now.getFullYear(),
  );
  function choose(d: string) {
    pick(d);
    firstWeek(false);
    roll(undefined);
    skip(0);
  }
  function jumpMonth(n: number) {
    const first = data!.days.find((d) => d.day.startsWith(months[n]));
    if (first) choose(first.day);
  }
  const events: Record<Milestone, string> = {
    first: L("Первое сообщение", "First message"),
    photo: L("Первое фото", "First photo"),
    voice: L("Первое голосовое", "First voice note"),
    morning: L("Первое «доброе утро»", "First good morning"),
    night: L("Первое «спокойной ночи»", "First good night"),
    heart: L("Первое сердечко", "First heart"),
    return: L("После самой долгой паузы", "After the longest break"),
    peak: L("Самый активный день", "Busiest day"),
    reaction: L("Больше всего реакций", "Most reactions"),
    daily: L("Первая неделя без пауз", "First week without a gap"),
    last: L("Последнее сообщение", "Last message"),
  };
  return (
    <div className="recollection">
      <div className="stack">
        <section className="panel month-box">
          <header>
            <button
              className="icon-button"
              disabled={position === 0}
              aria-label={L("Предыдущий месяц", "Previous month")}
              onClick={() => jumpMonth(position - 1)}
            >
              <ChevronLeft />
            </button>
            <select
              className="month-picker"
              aria-label={L("Выбрать месяц", "Choose month")}
              value={position}
              onChange={(e) => jumpMonth(+e.target.value)}
            >
              {months.map((m, i) => (
                <option key={m} value={i}>
                  {monthName(m, locale === "ru")}
                </option>
              ))}
            </select>
            <button
              className="icon-button"
              disabled={position === months.length - 1}
              aria-label={L("Следующий месяц", "Next month")}
              onClick={() => jumpMonth(position + 1)}
            >
              <ChevronRight />
            </button>
          </header>
          <div className="calendar">
            {weekdays.map((d) => (
              <small key={d}>{d}</small>
            ))}
            {Array.from({ length: leading }, (_, i) => (
              <span key={"blank" + i} />
            ))}
            {Array.from({ length: nDays }, (_, i) => {
              const key = isoDay(start + i * DAY),
                count = calendar.get(key)?.count || 0,
                level = count ? 1 + Math.floor((count / data.peak) * 4) : 0;
              const label = date(key, true) + " · " + num(count);
              return (
                <button
                  key={key}
                  disabled={!count}
                  aria-label={label}
                  title={label}
                  aria-pressed={
                    random === undefined &&
                    (week
                      ? count > 0 &&
                        Date.parse(key) >= Date.parse(day) &&
                        Date.parse(key) < Date.parse(day) + 7 * DAY
                      : day === key)
                  }
                  onClick={() => choose(key)}
                  data-level={level}
                >
                  {i + 1}
                  <i />
                </button>
              );
            })}
          </div>
          <input
            aria-label={L("Пройти по истории", "Move through the archive")}
            aria-valuetext={date(day, true)}
            type="range"
            min="0"
            max={data.days.length - 1}
            value={Math.max(0, index)}
            onChange={(e) => choose(data.days[Number(e.target.value)].day)}
          />
          <div className="date-ends">
            <span>{date(selection.info.from, true)}</span>
            <span>{date(selection.info.to, true)}</span>
          </div>
          {onThisDay.length > 0 && (
            <div className="anniversary">
              <h3>{L("В этот день", "On this day")}</h3>
              {onThisDay.map((d) => (
                <button key={d.day} className="go" onClick={() => choose(d.day)}>
                  {date(d.day, true)} <ArrowRight size={15} />
                </button>
              ))}
            </div>
          )}
        </section>
        <Panel title={L("Памятные даты", "Milestones")} className="events">
          {data.events.map((e) => (
            <button
              key={e.key}
              onClick={() => {
                choose(isoDay(e.message.time));
                inspect(e.message.id);
              }}
            >
              <span>{events[e.key]}</span>
              <time>{date(e.message.time, true)}</time>
            </button>
          ))}
          <button
            className="go"
            onClick={() => {
              choose(selection.info.from);
              firstWeek(true);
              if (window.innerWidth < 731)
                document.querySelector(".memory-thread")?.scrollIntoView({ block: "start" });
            }}
          >
            {L("Первая неделя чата", "The first week")} <ArrowRight size={14} />
          </button>
        </Panel>
      </div>
      <section className="panel memory-thread">
        <header className="panel-head">
          <div>
            <h2>
              {random !== undefined
                ? L("Из переписки", "Random memory")
                : week
                  ? L("Первая неделя", "First week")
                  : date(day, true)}
            </h2>
            <small>
              {random !== undefined
                ? date(memory?.rows[0]?.time || day, true)
                : L("Сообщений", "Messages") +
                  " · " +
                  num(week ? (memory?.total ?? 0) : selected?.count || 0)}
            </small>
          </div>
          <button
            className="btn"
            onClick={() => {
              skip(0);
              firstWeek(false);
              roll(Math.floor(Math.random() * 2147483647));
            }}
          >
            <Dices />
            {random !== undefined ? L("Другой", "Another") : L("Случайный момент", "Surprise me")}
          </button>
        </header>
        {random !== undefined && memory?.rows.length ? (
          <button
            className="go"
            onClick={() => choose(isoDay(memory.rows.find((m) => m.id === memory.pivot)!.time))}
          >
            {L("Открыть весь день", "Read the full day")}
            <ArrowRight size={14} />
          </button>
        ) : null}
        {memory?.terms.length ? (
          <p className="topic-line">{memory.terms.map((t) => t.label).join(" · ")}</p>
        ) : null}
        {!memory ? (
          <Loading />
        ) : (
          <>
            <Transcript rows={memory.rows} compactDates={random === undefined && !week} />
            <Pager
              limit={25}
              total={memory.total}
              offset={offset}
              onChange={(n) => {
                skip(n);
                document.querySelector(".memory-thread")?.scrollIntoView({ block: "start" });
              }}
            />
          </>
        )}
      </section>
    </div>
  );
}

export function PhraseView() {
  const { L, num, date, locale, kinds } = useFormat(),
    { inspect, selection } = useStudio();
  const [input, type] = useState(""),
    [q, submit] = useState(""),
    [author, setAuthor] = useState("");
  const [key, select] = useState(""),
    [filter, set] = useState("common"),
    [offset, skip] = useState(0);
  const [length, limit] = useState(() => (window.innerWidth < 731 ? 5 : 10));
  useEffect(() => {
    const resize = () => {
      const n = window.innerWidth < 731 ? 5 : 10;
      limit(n);
      skip((offset) => Math.floor(offset / n) * n);
    };
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const options = selection.info.people;
  const result = useStudy("sayings", { phrase: q, author });
  const reset = () => {
    select("");
    skip(0);
  };
  const list = useMemo(() => {
    if (!result) return [];
    if (q) return result;
    if (filter === "forgotten") return result.filter((p) => p.quiet >= 30).sort((a, b) => b.quiet - a.quiet);
    if (filter === "returned") return result.filter((p) => p.gap >= 30).sort((a, b) => b.gap - a.gap);
    if (filter === "solo") return result.filter((p) => p.people === 1);
    if (filter === "surge")
      return result
        .filter((p) => p.monthly.length > 1 && p.above / p.count > 0.5)
        .sort((a, b) => b.above / b.count - a.above / a.count);
    if (filter === "words") return result.filter((p) => !p.term.includes(" "));
    return result
      .filter((p) => p.term.includes(" ") && p.people >= 2)
      .sort((a, b) => b.count + b.whole - (a.count + a.whole));
  }, [result, q, filter]);
  const active = list.find((p) => p.term === key) || list[offset];
  const timeline = useMemo(
    () =>
      monthEntries(new Map(active?.monthly.map((x) => [x.month, x.count]) || []), () => 0).map(
        ([month, count]) => ({ month, count }),
      ),
    [active],
  );
  return (
    <div className="stack">
      <form
        className="lookup"
        onSubmit={(e) => {
          e.preventDefault();
          submit(input.trim());
          reset();
        }}
      >
        <label>
          <Search />
          <input
            value={input}
            onChange={(e) => {
              type(e.target.value);
              if (!e.target.value) {
                submit("");
                reset();
              }
            }}
            type="search"
            maxLength={128}
            aria-label={L("Слово или фраза", "Word or phrase")}
            placeholder={L("Слово, фраза или прозвище", "Find a first hello or nickname")}
          />
        </label>
        <select
          aria-label={L("Кто использовал", "Used by")}
          className="field"
          value={author}
          onChange={(e) => {
            setAuthor(e.target.value);
            reset();
          }}
        >
          <option value="">{L("Все участники", "Everyone")}</option>
          {options.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button className="btn primary">{L("Найти", "Find")}</button>
      </form>
      <div className="phrase-grid">
        <Panel
          title={q ? L("Поиск", "Search") : L("Выражения", "Expressions")}
          action={
            q ? (
              <button
                className="go"
                onClick={() => {
                  submit("");
                  type("");
                  reset();
                }}
              >
                {L("Сбросить", "Reset")}
              </button>
            ) : (
              <select
                className="field"
                aria-label={L("Группа слов", "Phrase list")}
                value={filter}
                onChange={(e) => {
                  reset();
                  set(e.target.value);
                }}
              >
                <option value="common">{L("Общие фразы", "Shared")}</option>
                <option value="words">{L("Слова", "Words")}</option>
                <option value="solo">{L("Только у одного", "One author")}</option>
                <option value="forgotten">{L("Забытые", "Faded")}</option>
                <option value="returned">{L("Вернулись", "Returned")}</option>
                <option value="surge">{L("Всплеск", "Spiked")}</option>
              </select>
            )
          }
        >
          {filter !== "common" && !q && (
            <p className="note">
              {filter === "forgotten"
                ? L("Не встречались за последние 30 дней чата.", "Absent for the final 30 days.")
                : filter === "returned"
                  ? L("Снова появились после паузы от 30 дней.", "Returned after 30+ days.")
                  : filter === "surge"
                    ? L("Больше половины упоминаний за один месяц.", "More than half in one month.")
                    : null}
            </p>
          )}
          <div className="phrase-list">
            {list.slice(offset, offset + length).map((p) => (
              <button
                key={p.term}
                aria-pressed={p === active}
                onClick={() => {
                  select(p.term);
                  if (window.innerWidth < 800) document.querySelector(".phrase-detail")?.scrollIntoView();
                }}
              >
                <span>{p.term}</span>
                <b>{num(p.count)}</b>
              </button>
            ))}
          </div>
          <Pager
            limit={length}
            total={list.length}
            offset={offset}
            onChange={(n) => {
              skip(n);
              select("");
            }}
          />
          {!list.length && result && (
            <p className="note">
              {L(
                "Совпадений нет. Попробуйте другое выражение или категорию.",
                "No matches. Try another expression or category.",
              )}
            </p>
          )}
        </Panel>
        {!result ? (
          <Loading />
        ) : !active ? (
          <Empty>
            {L(
              "Введите слово или фразу выше, чтобы найти первое упоминание.",
              "Search for a word or phrase above to trace its first use.",
            )}
          </Empty>
        ) : (
          <section className="panel phrase-detail">
            <h2 dir="auto">«{active.term}»</h2>
            <p className="metric-caption">
              {L("Сообщений", "Messages")} · {num(active.count)} &nbsp; {L("Авторов", "Authors")} ·{" "}
              {num(active.people)}
            </p>
            <button className="origin" onClick={() => inspect(active.first.id)}>
              <span>
                <strong>{active.first.name}</strong> · {date(active.first.time, true)}
              </span>
              <p>{cut(smallText(active.first, kinds), 240)}</p>
              <span className="go">
                {L("Первое упоминание", "First appearance")} <ArrowRight size={14} />
              </span>
            </button>
            {active.monthly.length > 1 && (
              <>
                <h3>{L("По месяцам", "By month")}</h3>
                <div className="phrase-series" style={{ gap: Math.min(5, 85 / timeline.length) + "px" }}>
                  {timeline.map((m) => (
                    <div
                      key={m.month}
                      title={monthName(m.month, locale === "ru") + " · " + m.count}
                      style={{ height: (m.count / active.above) * 100 + "%" }}
                    />
                  ))}
                </div>
                <MonthAxis months={timeline.map((m) => m.month)} />
                <p className="note">
                  {L("Пик", "Peak")} · {monthName(active.peak, locale === "ru")} · {num(active.above)}
                </p>
              </>
            )}
            {active.gap >= 30 && active.returnId && (
              <button className="go" onClick={() => inspect(active.returnId!)}>
                {L("Вернулось через ", "Returned after ") + num(active.gap) + L(" дн.", " days")}
                <ArrowRight size={14} />
              </button>
            )}
            {active.first.id !== active.lastId && (
              <button className="go last-use" onClick={() => inspect(active.lastId)}>
                {L("Последнее упоминание", "Last mentioned")} · {date(active.last, true)}
                <ArrowRight size={14} />
              </button>
            )}
            <h3>{L("Кто и когда впервые написал", "First use by author")}</h3>
            <div className="adoption">
              {active.people > active.adopted.length && (
                <p className="note">{L("Первые 60 авторов", "First 60 authors")}</p>
              )}
              {active.adopted.map((p) => (
                <button key={p.person} onClick={() => inspect(p.id)}>
                  <span>{p.name}</span>
                  <time>{date(p.time, true)}</time>
                  <b>{num(p.count)}</b>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
