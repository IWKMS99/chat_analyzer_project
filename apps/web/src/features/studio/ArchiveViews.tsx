import { useEffect, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { Empty, Panel, Pager, useFormat } from "../local/ui";
import {
  useStudio,
  useStudy,
  Loading,
  Playback,
  ChartCursor,
  monthName,
  smallText,
  clock,
  Attach,
  LocalMedia,
} from "./session";
import { SearchFilters, FilterToggle, emptySearch, invalidRange } from "./SearchFilters";
import { cut } from "./shared";
import { desktop } from "../app/hooks/useUrlState";

export function Account() {
  const { archive, go, selection } = useStudio(),
    { L, locale, num, date, kinds, duration } = useFormat();
  const [year, choose] = useState(0),
    [self, identify] = useState<string>(),
    [mine, setMine] = useState(false);
  const [at, move] = useState(-1),
    [cumulative, sum] = useState(true),
    [mode, focus] = useState<"all" | "new" | "quiet" | "again">("all");
  const [offset, page] = useState(0);
  const data = useStudy("account", { year, person: self, sentOnly: mine });
  function reset() {
    page(0);
    move(-1);
  }
  if (!data) return <Loading />;
  const { frames } = data;
  const open = (i: number) => {
    if (i !== selection.info.index) archive.load(undefined, i);
    go("overview");
  };
  const idx = at < 0 ? frames.length - 1 : Math.min(at, frames.length - 1);
  const ranks = (cumulative ? frames[idx]?.ranks : frames[idx]?.leaders) || [];
  const frameLabels = frames.map((f) => monthName(f.month, locale === "ru"));
  const maximum = Math.max(1, ...frames.map((x) => x.count));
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
  const topRank = Math.max(1, ...ranks.map((x) => x.count));
  return (
    <div className="stack">
      <div className="account-filter">
        <select
          className="field"
          value={year}
          aria-label={L("Год", "Year")}
          onChange={(e) => {
            choose(+e.target.value);
            reset();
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
              reset();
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
                reset();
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
        <Panel
          title={L("Круг общения", "People over time")}
          action={
            <select
              className="field"
              value={cumulative ? "sum" : "month"}
              aria-label={L("Рейтинг", "Ranking")}
              onChange={(e) => sum(e.target.value === "sum")}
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
        <Panel
          title={L("Переписки", "Conversations")}
          action={
            <select
              className="field"
              value={mode}
              aria-label={L("Какие чаты", "Conversation filter")}
              onChange={(e) => {
                focus(e.target.value as typeof mode);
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

export function Across() {
  const { selection, inspect, librarySearch } = useStudio();
  const { L, num, kinds, date } = useFormat();
  const [input, type] = useState(""),
    [q, submit] = useState(""),
    [exact, switchTo] = useState(false),
    [room, choose] = useState(-1),
    [offset, skip] = useState(0);
  const [expanded, toggle] = useState(false),
    [options, setOptions] = useState(emptySearch),
    [author, setAuthor] = useState("");
  const { author: name, kind, from, to } = options;
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAuthor(name.trim());
      skip(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [name]);
  const active = [from, to, kind, author].filter(Boolean).length;
  const invalid = invalidRange(options);
  const searching = !!q || active > 0;
  const data = useStudy(
    "findAcross",
    { query: q, exact, chat: room < 0 ? undefined : room, kind: kind || undefined, author, from, to, offset },
    searching && !invalid,
  );
  function resetFilters() {
    setOptions(emptySearch);
    setAuthor("");
    skip(0);
    switchTo(false);
    choose(-1);
  }
  return (
    <div className="stack">
      <form
        className="lookup"
        id="archive-question"
        onSubmit={(e) => {
          e.preventDefault();
          skip(0);
          setAuthor(name.trim());
          submit(input.trim());
        }}
      >
        <label>
          <Search />
          <input
            type="search"
            maxLength={320}
            value={input}
            onChange={(e) => {
              type(e.target.value);
              if (!e.target.value) submit("");
            }}
            placeholder={L("Кто советовал кафе у вокзала?", "Who suggested a café near the station?")}
            id="across-search"
            aria-label={L("Вопрос по архиву", "Ask the archive")}
          />
        </label>
        <select
          className="field"
          aria-label={L("Поиск в чате", "Chat scope")}
          value={room}
          onChange={(e) => {
            choose(+e.target.value);
            skip(0);
          }}
        >
          <option value={-1}>{L("Все чаты", "All chats")}</option>
          {selection.info.chats.map((c, i) => (
            <option key={i} value={i}>
              {c.name}
            </option>
          ))}
        </select>
        <button className="btn primary" disabled={invalid || !(input.trim() || name.trim() || active)}>
          {L("Найти", "Search")}
        </button>
      </form>
      <div className="account-filter query-row">
        <FilterToggle expanded={expanded} toggle={toggle} value={options} />
        <label className="check-row">
          <input
            type="checkbox"
            checked={exact}
            onChange={(e) => {
              switchTo(e.target.checked);
              skip(0);
            }}
          />
          {L("Точная фраза", "Exact phrase")}
        </label>
        {(active > 0 || name || room >= 0 || exact) && (
          <button className="go" onClick={resetFilters}>
            {L("Сбросить", "Reset")}
          </button>
        )}
        {desktop && (
          <button className="go" onClick={() => librarySearch(input.trim())}>
            {L("Поиск по смыслу в библиотеке", "Semantic search in library")} <ArrowRight size={15} />
          </button>
        )}
      </div>
      <SearchFilters
        expanded={expanded}
        form="archive-question"
        value={options}
        change={(v) => {
          setOptions(v);
          skip(0);
        }}
      />
      {invalid ? null : !searching ? (
        <section className="panel search-intro">
          <h2>{L("Что вы хотите найти?", "What are you looking for?")}</h2>
          <p className="muted">
            {L(
              "Поиск учитывает слова, похожие выражения, месяц, год и ссылки. Откройте результат, чтобы посмотреть соседние сообщения.",
              "Search by keywords, related expressions, month, year and links. Open a result to read nearby messages.",
            )}
          </p>
          {[
            selection.demo
              ? L("Где мы встречались в октябре?", "Where did we meet in October?")
              : L("Найди ссылки", "Find links"),
            L("Кто советовал кафе?", "Who recommended a café?"),
            L("Найди ссылку на афишу", "Find a link to a poster"),
          ].map((t) => (
            <button
              className="go"
              key={t}
              onClick={() => {
                type(t);
                submit(t);
                skip(0);
                switchTo(false);
              }}
            >
              {t}
              <ArrowRight size={14} />
            </button>
          ))}
        </section>
      ) : !data ? (
        <Loading />
      ) : (
        <Panel title={L("Найдено", "Matches") + " · " + num(data.total)}>
          {data.rows.length === 0 && (
            <Empty>
              {L(
                "Ничего не нашлось. Проверьте фильтры или сократите запрос.",
                "No matches. Check the filters or shorten your query.",
              )}
            </Empty>
          )}
          {data.rows.map((hit) => (
            <button
              className="hit"
              key={hit.chat + "/" + hit.message.id}
              onClick={() => inspect(hit.message.id, hit.chat)}
            >
              <header>
                <strong>{hit.room}</strong>
                <time>
                  {date(hit.message.time, true)} · {clock(hit.message.time)}
                </time>
              </header>
              <p>
                <b>{hit.message.name}</b> · {cut(smallText(hit.message, kinds), 360)}
              </p>
              {hit.links.map((link, i) => (
                <small key={i}>{cut(link, 160)}</small>
              ))}
            </button>
          ))}
          {data.total > 10000 && (
            <p className="note">
              {L(
                "Показаны первые 10 000 совпадений. Уточните запрос или выберите даты.",
                "Showing the top 10,000 matches. Narrow the search or choose dates.",
              )}
            </p>
          )}
          <Pager
            total={Math.min(10000, data.total)}
            limit={20}
            offset={offset}
            onChange={(n) => {
              skip(n);
              document.querySelector(".lookup")?.scrollIntoView({ block: "center" });
            }}
          />
        </Panel>
      )}
    </div>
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

export function Voice() {
  const { L, num, duration, date } = useFormat();
  const { selection, inspect, go, attachments } = useStudio();
  const [author, pick] = useState<string>(""),
    [query, search] = useState(""),
    [offset, skip] = useState(0);
  const info = useStudy("voiceNotes", { author, query, offset });
  const [input, change] = useState("");
  return (
    <div className="stack">
      <form
        className="lookup"
        onSubmit={(e) => {
          e.preventDefault();
          search(input.trim());
          skip(0);
        }}
      >
        <label>
          <Search />
          <input
            type="search"
            value={input}
            onChange={(e) => {
              change(e.target.value);
              if (!e.target.value) search("");
            }}
            placeholder={L("Поиск в расшифровках", "Search transcripts")}
            aria-label={L("Поиск в расшифровках", "Search transcripts")}
          />
        </label>
        <select
          className="field"
          aria-label={L("Автор голосовых", "Voice note author")}
          value={author}
          onChange={(e) => {
            pick(e.target.value);
            skip(0);
          }}
        >
          <option value="">{L("Все участники", "Everyone")}</option>
          {selection.info.people.map((p) => (
            <option value={p.id} key={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button className="btn">{L("Найти", "Search")}</button>
      </form>
      {!info ? (
        <Loading />
      ) : (
        <div className="voice-layout">
          <div className="stack">
            <Panel title={L("Голосовые", "Voice notes")}>
              <div className="mini-stats">
                <div>
                  <span>{L("Записи", "Notes")}</span>
                  <b>{num(info.total)}</b>
                </div>
                <div>
                  <span>{L("Общее время", "Total time")}</span>
                  <b>{info.withLength ? duration(info.totalTime) : "—"}</b>
                </div>
                <div>
                  <span>{L("Расшифровано", "Transcribed")}</span>
                  <b>{num(info.withText)}</b>
                </div>
              </div>
              {info.withLength !== info.total && (
                <p className="note">
                  {L("Длительность указана у ", "Duration known for ")}
                  {num(info.withLength)} {L("из", "of")} {num(info.total)}
                </p>
              )}
              {info.longest && (
                <button className="go" onClick={() => inspect(info.longest!.id)}>
                  {L("Самое длинное", "Longest note")} · {duration(info.longest.seconds!)}{" "}
                  <ArrowRight size={15} />
                </button>
              )}
            </Panel>
            <Panel title={L("Записи и текст", "Audio & transcripts")}>
              <Attach />
              {!!attachments.size && (
                <p className="note">
                  {L(
                    "Доступны записи, для которых в JSON есть путь к файлу.",
                    "Only recordings referenced in JSON are available.",
                  )}
                </p>
              )}
              {desktop ? (
                <button className="go" onClick={() => go("library")}>
                  {L("Расшифровать в библиотеке", "Transcribe in library")}
                  <ArrowRight size={15} />
                </button>
              ) : (
                <p className="note">
                  {L(
                    "В настольном приложении Whisper может расшифровать файлы из папки voice_messages.",
                    "Whisper in the desktop app can transcribe the voice_messages folder.",
                  )}
                </p>
              )}
            </Panel>
            {info.topics.length > 0 && (
              <Panel title={L("Частые слова", "Top spoken words")}>
                {info.topics.map((t) => (
                  <button
                    className="topic"
                    key={t.label}
                    onClick={() => {
                      change(t.label);
                      search(t.label);
                      skip(0);
                    }}
                  >
                    {t.label} · {num(t.count)}
                  </button>
                ))}
              </Panel>
            )}
          </div>
          <Panel title={L("По времени", "Recent first")} action={<small>{num(info.hits)}</small>}>
            {info.rows.map((m) => (
              <article className="voice-line" key={m.id}>
                <button onClick={() => inspect(m.id)}>
                  <b>{m.name}</b>
                  <time>
                    {date(m.time, true)} · {clock(m.time)}
                  </time>
                  <span>{duration(m.seconds ?? null)}</span>
                  <ArrowRight size={14} />
                </button>
                <LocalMedia m={m} />
                <p>{m.transcript || m.text}</p>
              </article>
            ))}
            {!info.rows.length && (
              <Empty>{L("Голосовых по этим условиям нет.", "No matching voice notes.")}</Empty>
            )}
            <Pager total={info.hits} offset={offset} limit={20} onChange={skip} />
          </Panel>
        </div>
      )}
    </div>
  );
}
