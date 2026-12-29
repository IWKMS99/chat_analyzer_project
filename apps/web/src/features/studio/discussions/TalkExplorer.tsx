import { useEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Highlight } from "../../../shared/Highlight";
import { emptySearch, FilterToggle, invalidRange, SearchFilters } from "../../../shared/SearchFilters";
import { clock } from "../../../shared/timeline";
import { useFormat, Empty, Pager } from "../../../shared/ui";
import { useStudy } from "../studioContext";
import { Loading } from "../Transcript";
import { ExplorerSearch } from "./ExplorerSearch";
import { ReadingPane } from "./ReadingPane";
import { type Query, type Entry, LIST_SIZE, type Mode, type Sort } from "./talks";

function summary(item: Entry, q: Query, { L, num, messageCount, duration }: ReturnType<typeof useFormat>) {
  if (q.sort === "reactions") return L("Реакции", "Reactions") + " · " + num(item.reactions);
  if (q.mode === "inquiries") {
    return item.wait === null
      ? L("Без прямого ответа", "No direct reply")
      : L("Ответ через ", "Reply in ") + duration(item.wait / 1000);
  }
  if (q.sort === "peak") return num(item.peak) + L(" за 10 мин", " in 10 min");
  if (q.sort === "pause") return L("Пауза ", "Gap ") + duration((item.pause ?? 0) / 1000);
  return messageCount(item.size);
}

function TalkResults({ q, offset, onPage }: { q: Query; offset: number; onPage: (n: number) => void }) {
  const f = useFormat(),
    { date, L, kinds } = f;
  const result = useStudy("discussions", { ...q, offset });
  const [selected, select] = useState<string>();
  const [reading, show] = useState(false);
  const split = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);

  function close() {
    show(false);
    requestAnimationFrame(() =>
      split.current?.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus(),
    );
  }
  useEffect(() => {
    if (!reading) return;
    if (back.current?.offsetWidth) {
      back.current.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && back.current?.offsetWidth && !document.querySelector("dialog[open]")) close();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [reading, selected]);

  if (!result) return <Loading />;
  if (!result.total)
    return (
      <Empty>
        {q.query || q.person || q.kind || q.from || q.to
          ? L("Совпадений нет", "No matches")
          : q.mode === "threads"
            ? L("В этом чате нет веток ответов", "No reply threads in this chat")
            : q.mode === "inquiries"
              ? L("Вопросов не найдено", "No questions found")
              : L("Нет разговоров из двух и более сообщений", "No discussions with two or more messages")}
      </Empty>
    );
  const current = result.items.find((entry) => entry.id === selected) ?? result.items[0];
  return (
    <div className={"talk-split" + (reading ? " reading" : "")} ref={split}>
      <div className="talk-list">
        <div className="talk-options" key={offset}>
          {result.items.map((item) => (
            <button
              key={item.id}
              className="talk-item"
              aria-current={item.id === current.id ? "true" : undefined}
              onClick={() => {
                select(item.id);
                show(true);
              }}
            >
              <span className="talk-when">
                <time>
                  {date(item.from, true)} · {clock(item.from)}
                </time>
                <span className="talk-count">{summary(item, q, f)}</span>
              </span>
              <span className="talk-preview" dir="auto">
                <strong>{item.quote.name}</strong>
                {" · "}
                <Highlight query={q.query} value={item.quote.text || kinds[item.quote.kind]} />
              </span>
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          ))}
        </div>
        <Pager
          compact={L("Разговоры", "Discussions")}
          offset={offset}
          limit={LIST_SIZE}
          total={result.total}
          onChange={(n) => {
            select(undefined);
            show(false);
            onPage(n);
          }}
        />
      </div>
      <ReadingPane key={current.id} item={current} q={q} back={back} onBack={close} />
    </div>
  );
}

export function Talks({ mode }: { mode: Mode }) {
  const { L } = useFormat();
  const sessions = mode === "conversations",
    questions = mode === "inquiries";
  const [q, set] = useState<Query>({
    mode,
    sort: sessions ? "peak" : questions ? "recent" : "longest",
    gap: 30,
    status: "all",
  });
  const [offset, page] = useState(0);
  const [expanded, expand] = useState(false);
  const [filters, filter] = useState(emptySearch);
  const labels: Record<Sort, string> = {
    peak: L("Пик за 10 минут", "Busiest 10 min"),
    recent: L("Сначала новые", "Newest first"),
    longest: L("По числу реплик", "Most messages"),
    reactions: L("Больше реакций", "Most reactions"),
    pause: L("Долгая пауза", "Longest gap"),
    slowest: L("Долго ждали", "Longest wait"),
  };
  const sorts: Sort[] = sessions
    ? ["peak", "recent", "longest", "reactions", "pause"]
    : questions
      ? ["recent", "reactions", ...(q.status !== "open" ? ["slowest" as const] : [])]
      : ["longest", "recent", "reactions"];
  function update(patch: Partial<Query>) {
    set({ ...q, ...patch });
    page(0);
  }
  return (
    <div className="explorer">
      <form id="discussion-filters" className="explorer-tools" onSubmit={(e) => e.preventDefault()}>
        <ExplorerSearch
          label={questions ? L("Найти вопрос", "Find a question") : L("Найти фразу", "Find a phrase")}
          value={q.query ?? ""}
          update={(query) => update({ query })}
        />
        {sessions && (
          <select
            className="field"
            value={q.gap}
            aria-label={L("Пауза между разговорами", "Gap between discussions")}
            onChange={(e) => update({ gap: Number(e.target.value) })}
          >
            {[15, 30, 60, 180].map((gap) => (
              <option key={gap} value={gap}>
                {L("Пауза ", "Gap ") + (gap >= 60 ? gap / 60 + L(" ч", "h") : gap + L(" мин", " min"))}
              </option>
            ))}
          </select>
        )}
        {questions && (
          <select
            className="field"
            aria-label={L("Прямые ответы", "Direct replies")}
            value={q.status}
            onChange={(e) => {
              const status = e.target.value as Query["status"];
              update({ status, sort: status !== "answered" && q.sort === "slowest" ? "recent" : q.sort });
            }}
          >
            <option value="all">{L("Все вопросы", "All questions")}</option>
            <option value="open">{L("Без прямого ответа", "No direct reply")}</option>
            <option value="answered">{L("С прямым ответом", "With a direct reply")}</option>
          </select>
        )}
        <select
          className="field"
          aria-label={L("Сортировка", "Sort by")}
          value={q.sort}
          onChange={(e) =>
            update({
              sort: e.target.value as Sort,
              status: e.target.value === "slowest" ? "answered" : q.status,
            })
          }
        >
          {sorts.map((key) => (
            <option key={key} value={key}>
              {labels[key]}
            </option>
          ))}
        </select>
        <FilterToggle expanded={expanded} toggle={expand} value={filters} />
      </form>
      <SearchFilters
        expanded={expanded}
        value={filters}
        form="discussion-filters"
        change={(next) => {
          filter(next);
          update({ person: next.author, kind: next.kind, from: next.from, to: next.to });
        }}
      />
      {!invalidRange(filters) && <TalkResults key={JSON.stringify(q)} q={q} offset={offset} onPage={page} />}
    </div>
  );
}
