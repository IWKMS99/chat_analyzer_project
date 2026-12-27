import { useEffect, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { Empty, Panel, Pager, useFormat } from "../../shared/ui";
import { useStudio, useStudy } from "./studioContext";
import { Loading } from "./Transcript";
import { clock } from "../../shared/timeline";
import { cut, smallText } from "./shared";
import { SearchFilters, FilterToggle, emptySearch, invalidRange } from "../../shared/SearchFilters";
import { desktop } from "../app/hooks/useUrlState";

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
            placeholder={L("Кто советовал кафе?", "Who suggested a café?")}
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
