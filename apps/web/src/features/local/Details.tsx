import { LineActions } from "../studio/session";
import { useState, useMemo, useEffect } from "react";
import { ArrowRight, ArrowDown, ArrowUp, Search, Heart, ChevronDown, X } from "lucide-react";
import { useSearch, type Archive } from "./useArchive";
import type { Filters, Info, Report, Row, Kind, Person } from "./engine";
import type { Drill } from "./Charts";
import { Avatar, Panel, Go, Empty, Pager, useFormat, pad } from "../../shared/ui";

interface Shared {
  info: Info;
  report: Report;
  drill: Drill;
}

function identities(info: Info) {
  const names = new Map(info.people.map(({ id, name }, i) => [id, { name, i }]));
  const seen = new Set<string>(),
    duplicates = new Set<string>();
  for (const { name } of info.people) {
    if (seen.has(name)) duplicates.add(name);
    seen.add(name);
  }
  return (id: string) => {
    const { name, i } = names.get(id) ?? { name: id, i: 0 };
    return (
      <span className="identity">
        <Avatar name={name} index={i} />
        <span title={name + " · " + id}>
          {name}
          {duplicates.has(name) && <small> · {id}</small>}
        </span>
      </span>
    );
  };
}
export function Summary({ report: r }: { report: Report }) {
  const { num, L, duration } = useFormat();
  const stats = [
    [L("Сообщения", "Messages"), num(r.total)],
    [L("Участники", "Participants"), num(r.people.length)],
    [L("Активные дни", "Active days"), num(r.daily.length)],
    [L("Реакции", "Reactions"), num(r.reactions)],
    [L("Медиана ответа", "Median reply time"), duration(r.medianSec)],
  ];
  return (
    <dl className="stats overview-stats">
      {stats.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd className={value === "—" ? "missing" : ""}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Leaders({ info, report, drill, more }: Shared & { more: () => void }) {
  const { num, L, pct } = useFormat();
  const identity = useMemo(() => identities(info), [info]);
  return (
    <Panel
      title={L("Участники", "Participants")}
      action={<Go label={L("Все", "All") + " " + num(report.people.length)} onClick={more} />}
      className="leaders"
    >
      <div className="list-people">
        {report.people.slice(0, 5).map((p) => (
          <button key={p.id} onClick={() => drill({ person: p.id })}>
            {identity(p.id)}
            <strong>{num(p.count)}</strong>
            <span className="muted">{pct(p.count / report.total)}</span>
          </button>
        ))}
      </div>
      {report.people.length < 4 && (
        <div className="people-extra">
          {[
            [L("Слов", "Words"), report.words],
            [L("Прямых ответов", "Direct replies"), report.replies],
            [L("Медиа", "Media"), report.total - report.kinds.text],
          ].map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <b>{num(Number(value))}</b>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

export function WordList({ report, drill, more }: { report: Report; drill: Drill; more?: () => void }) {
  const { num, L } = useFormat();
  const [limit, change] = useState(10);
  return (
    <Panel
      title={L("Частые слова", "Frequent words")}
      className="words"
      action={more && <Go label={L("Все слова", "More")} onClick={more} />}
    >
      {!report.terms.length ? (
        <Empty>{L("Нет слов для рейтинга", "No terms to rank")}</Empty>
      ) : (
        <div className="term-list">
          {report.terms.slice(0, more ? 6 : limit).map((t) => (
            <button key={t.label} onClick={() => drill({ word: t.label })}>
              <span style={{ width: (t.count / report.terms[0].count) * 100 + "%" }} />
              <b>{t.label}</b>
              <em>{num(t.count)}</em>
            </button>
          ))}
        </div>
      )}
      {!more && (
        <>
          <p className="note">
            {L(
              "До 100 частых слов длиной от 3 до 64 символов. Ссылки и служебные слова пропускаем.",
              "Up to 100 terms of 3–64 characters, excluding links and common stop words.",
            )}
          </p>
          {report.terms.length > 10 && (
            <button className="go" onClick={() => change(limit === 10 ? 100 : 10)}>
              {limit === 10 ? L("Показать больше", "Show more") : L("Свернуть", "Show less")}
            </button>
          )}
        </>
      )}
    </Panel>
  );
}

export function People({ info, report, drill }: Shared) {
  const { num, duration, L } = useFormat();
  const identity = useMemo(() => identities(info), [info]);
  const [filter, set] = useState("");
  const [offset, jump] = useState(0);
  const [sort, by] = useState<keyof Person>("count");
  const [desc, reverse] = useState(true);
  const filtered = useMemo(
    () =>
      report.people
        .filter((p) => (p.name + " " + p.id).toLowerCase().includes(filter.toLowerCase()))
        .sort((a, b) => {
          const left = a[sort],
            right = b[sort];
          if (left === null || right === null) return Number(left === null) - Number(right === null);
          return (
            (desc ? -1 : 1) *
            (typeof left === "string" ? left.localeCompare(String(right)) : left - Number(right))
          );
        }),
    [report, filter, sort, desc],
  );
  const columns: Partial<Record<keyof Person, string>> = {
    name: L("Участник", "Name"),
    count: L("Сообщения", "Messages"),
    words: L("Слова", "Words"),
    media: L("Медиа", "Media"),
    starts: L("Начал бесед", "Starts"),
    reactions: L("Реакции", "Reactions"),
    replies: L("Ответы", "Replies"),
    medianSec: L("Медиана ответа", "Median reply"),
  };
  const keys = Object.keys(columns) as (keyof Person)[];
  return (
    <div className="stack">
      <Panel
        title={L("Авторы", "Authors") + " · " + num(filtered.length)}
        action={
          <input
            type="search"
            placeholder={L("Имя или ID", "Name or ID")}
            aria-label={L("Имя или ID", "Name or ID")}
            value={filter}
            onChange={(e) => {
              set(e.target.value);
              jump(0);
            }}
          />
        }
      >
        <div className="compact-authors">
          <div className="mobile-sort">
            <label className="select">
              {columns[sort]}
              <ChevronDown size={14} />
              <select
                value={sort}
                aria-label={L("Сортировать", "Sort by")}
                onChange={(e) => {
                  const k = e.target.value as keyof Person;
                  by(k);
                  reverse(k !== "name");
                  jump(0);
                }}
              >
                {keys.map((k) => (
                  <option key={k} value={k}>
                    {columns[k]}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="btn"
              onClick={() => {
                reverse(!desc);
                jump(0);
              }}
              aria-label={L("Изменить порядок", "Reverse order")}
            >
              {desc ? <ArrowDown /> : <ArrowUp />}
            </button>
          </div>
          {filtered.slice(offset, offset + 30).map((p) => (
            <details key={p.id}>
              <summary>
                {identity(p.id)}
                <b>
                  {sort === "medianSec"
                    ? duration(p.medianSec)
                    : num(sort === "name" ? p.count : Number(p[sort]))}
                </b>
                <ChevronDown size={16} />
              </summary>
              <dl>
                {keys.slice(1).map((k) => (
                  <div key={k}>
                    <dt>{columns[k]}</dt>
                    <dd>{k === "medianSec" ? duration(p.medianSec) : num(Number(p[k]))}</dd>
                  </div>
                ))}
              </dl>
              <button className="go" onClick={() => drill({ person: p.id })}>
                {L("Читать сообщения", "Read messages")}
                <ArrowRight size={15} />
              </button>
            </details>
          ))}
        </div>
        <div className="table-scroll">
          <table className="people-table">
            <thead>
              <tr>
                {keys.map((key) => (
                  <th key={key} aria-sort={sort === key ? (desc ? "descending" : "ascending") : undefined}>
                    <button
                      onClick={() => {
                        reverse(sort === key ? !desc : key !== "name");
                        by(key);
                        jump(0);
                      }}
                    >
                      {columns[key]}
                      {sort === key && (desc ? <ArrowDown size={14} /> : <ArrowUp size={14} />)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(offset, offset + 30).map((p) => (
                <tr key={p.id}>
                  {keys.map((key) => (
                    <td key={key}>
                      {key === "name" ? (
                        <button onClick={() => drill({ person: p.id })}>{identity(p.id)}</button>
                      ) : key === "medianSec" ? (
                        duration(p.medianSec)
                      ) : (
                        num(Number(p[key]))
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filtered.length && <Empty>{L("Никто не найден", "No matching authors")}</Empty>}
        <Pager total={filtered.length} limit={30} offset={offset} onChange={jump} />
        <p className="note">
          {L(
            "Беседу начинает тот, кто написал первым или после часа тишины. Нажмите на имя, чтобы посмотреть детали.",
            "The first message or a gap of one hour starts a conversation. Select a name to read their messages.",
          )}
        </p>
      </Panel>
      <Panel title={L("Кто кому отвечает", "Who replies to whom")}>
        {report.pairs.length ? (
          <div className="pairs">
            {report.pairs.slice(0, 10).map((pair, i) => (
              <div key={i}>
                {identity(pair.source)}
                <ArrowRight />
                {identity(pair.target)}
                <b>{num(pair.count)}</b>
              </div>
            ))}
          </div>
        ) : (
          <Empty>
            {L("Нет прямых ответов другим участникам", "No direct replies to other participants")}
          </Empty>
        )}
      </Panel>
    </div>
  );
}

function MessagesList({ rows, info }: { rows: Row[]; info: Info }) {
  const { date, kinds, num, L } = useFormat();
  const identity = useMemo(() => identities(info), [info]);
  return (
    <div className="results">
      {rows.map((m) => {
        const clock = new Date(m.time);
        return (
          <article key={m.id}>
            <header>
              {identity(m.person)}
              <time>
                {date(m.time, true)} · {pad(clock.getUTCHours())}:{pad(clock.getUTCMinutes())}
              </time>
              <LineActions id={m.id} />
            </header>
            {m.reply && <blockquote>{m.reply}</blockquote>}
            <p dir="auto">
              {m.kind !== "text" && (
                <small>
                  {
                    {
                      voice: L("Голосовое сообщение", "Voice note"),
                      sticker: L("Стикер", "Sticker"),
                      file: L("Файл", "File"),
                      video: L("Видео", "Video"),
                      photo: L("Фото", "Photo"),
                      other: kinds.other,
                    }[m.kind]
                  }{" "}
                </small>
              )}
              {m.text || m.transcript}
            </p>
            {m.reactions > 0 && (
              <footer>
                <Heart size={14} /> {num(m.reactions)}
              </footer>
            )}
          </article>
        );
      })}
    </div>
  );
}

export function Content({ info, report, drill }: Shared) {
  const { kinds, num, L, pct } = useFormat();
  return (
    <div className="board content-grid">
      <WordList report={report} drill={drill} />
      <div className="stack">
        <Panel title={L("Типы сообщений", "Message types")}>
          <div className="kinds">
            {(Object.keys(kinds) as Kind[])
              .sort((a, b) => report.kinds[b] - report.kinds[a])
              .map((k) => (
                <button key={k} disabled={!report.kinds[k]} onClick={() => drill({ kind: k })}>
                  <span>{kinds[k]}</span>
                  <b>{num(report.kinds[k])}</b>
                  <small>{pct(report.kinds[k] / report.total)}</small>
                </button>
              ))}
          </div>
        </Panel>
        <Panel title={L("Эмодзи в тексте", "Emoji in messages")}>
          <div className="symbols">
            {report.emojis.slice(0, 12).map((e) => (
              <button onClick={() => drill({ emoji: e.label })} key={e.label}>
                {e.label} <small>{num(e.count)}</small>
              </button>
            ))}
            {!report.emojis.length && <Empty>{L("Эмодзи нет", "No emoji")}</Empty>}
          </div>
        </Panel>
        <Panel title={L("Полученные реакции", "Reactions received")}>
          <div className="symbols">
            {report.reactionTypes.slice(0, 12).map((e) => (
              <span key={e.label}>
                {e.label} <small>{num(e.count)}</small>
              </span>
            ))}
            {!report.reactionTypes.length && <Empty>{L("Реакций нет", "No reactions")}</Empty>}
          </div>
        </Panel>
      </div>
      <Panel title={L("Больше всего реакций", "Most reactions")} className="wide">
        {report.starred.length ? (
          <MessagesList info={info} rows={report.starred} />
        ) : (
          <Empty>{L("Реакций нет", "No reactions")}</Empty>
        )}
      </Panel>
    </div>
  );
}
export function Messages({
  info,
  filters,
  send,
  apply,
}: {
  info: Info;
  filters: Filters;
  send: Archive["send"];
  apply: Drill;
}) {
  const { num, L, kinds } = useFormat();
  const [query, set] = useState(filters.query || "");
  const [oldest, change] = useState(false);
  const [offset, jump] = useState(0);
  useEffect(() => jump(0), [filters]);
  useEffect(() => set(filters.query || ""), [filters.query]);
  const limit = 25;
  const page = useSearch(send, filters, oldest, offset, limit);
  return (
    <div className="stack">
      <form
        className="finder"
        onSubmit={(e) => {
          e.preventDefault();
          apply({ query: query.trim() || undefined });
        }}
      >
        <label>
          <Search />
          <input
            id="message-search"
            placeholder={L("Поиск по фразе", "Find a phrase")}
            aria-label={L("Поиск по фразе", "Find a phrase")}
            value={query}
            onChange={(e) => set(e.target.value)}
          />
          {query && (
            <button
              type="button"
              aria-label={L("Очистить", "Clear")}
              onClick={() => {
                set("");
                apply({ query: undefined });
              }}
            >
              <X />
            </button>
          )}
        </label>
        <button className="btn primary">{L("Найти", "Search")}</button>
        <label className="select">
          {filters.kind ? kinds[filters.kind] : L("Все типы", "All types")}
          <ChevronDown size={14} />
          <select
            aria-label={L("Тип", "Type")}
            value={filters.kind || ""}
            onChange={(e) => apply({ kind: (e.target.value || undefined) as Kind | undefined })}
          >
            <option value="">{L("Все типы", "All types")}</option>
            {Object.entries(kinds).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <button
          className="btn"
          type="button"
          onClick={() => {
            change(!oldest);
            jump(0);
          }}
        >
          {oldest ? <ArrowUp /> : <ArrowDown />}
          {oldest ? L("Сначала старые", "Oldest first") : L("Сначала новые", "Newest first")}
        </button>
      </form>
      {!page ? (
        <div role="status">{L("Ищем…", "Searching…")}</div>
      ) : (
        <Panel
          title={L("Найдено", "Matches") + " · " + num(page.total)}
          action={
            page.total > limit && <Pager total={page.total} limit={limit} offset={offset} onChange={jump} />
          }
        >
          {page.total ? (
            <>
              <MessagesList rows={page.rows} info={info} />
              <Pager
                total={page.total}
                limit={limit}
                offset={offset}
                onChange={(n) => {
                  jump(n);
                  window.scrollTo(0, 0);
                }}
              />
            </>
          ) : (
            <Empty>
              {L(
                "Совпадений нет. Попробуйте другую фразу или сбросьте фильтры.",
                "No matches. Try another phrase or reset filters.",
              )}
            </Empty>
          )}
        </Panel>
      )}
    </div>
  );
}
