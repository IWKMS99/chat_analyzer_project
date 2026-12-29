import { useEffect, useState } from "react";
import { Check, ChevronDown, Copy } from "lucide-react";
import { Highlight } from "../../../shared/Highlight";
import { clock } from "../../../shared/timeline";
import { Empty, Pager, useFormat } from "../../../shared/ui";
import { BookmarkButton, Loading } from "../Transcript";
import { useStudio, useStudy } from "../studioContext";
import { ExplorerSearch } from "./ExplorerSearch";
import type { LinkQuery } from "./links";
import { LIST_SIZE } from "./talks";

function Occurrences({ url, query }: { url: string; query: string }) {
  const { L, kinds, date } = useFormat();
  const [offset, page] = useState(0);
  const result = useStudy("occurrences", { url, offset });
  const { inspect } = useStudio();
  if (!result) return <Loading />;
  return (
    <div className="link-matches">
      {result.items.map((row) => (
        <div key={row.id}>
          <button onClick={() => inspect(row.id)}>
            <strong dir="auto">{row.name}</strong>
            <time>
              {date(row.time, true)} · {clock(row.time)}
            </time>
            <span dir="auto">
              <Highlight value={row.text || kinds[row.kind]} query={query} />
            </span>
          </button>
          <BookmarkButton id={row.id} />
        </div>
      ))}
      {!result.total && <Empty>{L("Нет сообщений", "No messages")}</Empty>}
      <Pager
        compact={L("Упоминания", "Mentions")}
        limit={LIST_SIZE}
        offset={offset}
        onChange={page}
        total={result.total}
      />
    </div>
  );
}

function CopyAddress({ url }: { url: string }) {
  const { L } = useFormat();
  const [state, set] = useState<"ready" | "copied" | "manual">("ready");
  useEffect(() => {
    if (state !== "copied") return;
    const timer = setTimeout(() => set("ready"), 1800);
    return () => clearTimeout(timer);
  }, [state]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      set("copied");
    } catch {
      set("manual");
    }
  }
  const label = state === "copied" ? L("Скопировано", "Copied") : L("Скопировать ссылку", "Copy link");
  return (
    <>
      <button className="icon-button" title={label} aria-label={label} onClick={copy}>
        {state === "copied" ? <Check /> : <Copy />}
      </button>
      {state === "manual" && (
        <input
          className="field link-manual"
          readOnly
          autoFocus
          aria-label={L("Ссылка для копирования", "Copy this address")}
          value={url}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </>
  );
}

export function LinkShelf() {
  const { L, num, date, messageCount } = useFormat();
  const [q, set] = useState<LinkQuery>({ query: "", host: "", sort: "frequent", offset: 0 });
  const [expanded, expand] = useState("");
  const result = useStudy("linkList", q);
  const [hosts, remember] = useState<{ host: string; count: number }[]>([]);
  useEffect(() => {
    if (result) remember(result.hosts);
  }, [result]);
  function update(patch: Partial<LinkQuery>) {
    set({ ...q, offset: 0, ...patch });
    expand("");
  }
  return (
    <div className="explorer link-shelf">
      <div className="explorer-tools">
        <ExplorerSearch
          label={L("Адрес, текст или автор", "URL, text or author")}
          value={q.query}
          update={(query) => update({ query })}
        />
        <select
          className="field"
          aria-label={L("Сайт", "Site")}
          value={q.host}
          onChange={(e) => update({ host: e.target.value })}
        >
          <option value="">{L("Все сайты", "All sites")}</option>
          {q.host && !hosts.some((h) => h.host === q.host) && <option value={q.host}>{q.host}</option>}
          {hosts.map(({ host, count }) => (
            <option key={host} value={host}>
              {host} · {num(count)}
            </option>
          ))}
        </select>
        <select
          className="field"
          aria-label={L("Сортировка", "Sort by")}
          value={q.sort}
          onChange={(e) => update({ sort: e.target.value as LinkQuery["sort"] })}
        >
          <option value="frequent">{L("Часто присылали", "Most shared")}</option>
          <option value="recent">{L("Сначала новые", "Newest first")}</option>
          <option value="first">{L("Сначала старые", "Oldest first")}</option>
        </select>
      </div>
      {!result ? (
        <Loading />
      ) : !result.total ? (
        <Empty>{L("Ссылок не найдено", "No links found")}</Empty>
      ) : (
        <>
          {result.items.map((item) => (
            <article className="link-result" key={item.url}>
              <button
                className="link-title"
                aria-expanded={expanded === item.url}
                onClick={() => expand(expanded === item.url ? "" : item.url)}
              >
                <span className="link-address" dir="ltr">
                  <Highlight value={item.url} query={q.query} />
                </span>
                <span className="link-source">
                  {item.first.name} · {date(item.from, true)}
                </span>
                <span className="link-amount">
                  {messageCount(item.count)}
                  <ChevronDown size={16} />
                </span>
              </button>
              <CopyAddress url={item.url} />
              {expanded === item.url && <Occurrences url={item.url} query={q.query} />}
            </article>
          ))}
          <Pager
            compact={L("Ссылки", "Links")}
            total={result.total}
            offset={q.offset}
            limit={LIST_SIZE}
            onChange={(offset) => update({ offset })}
          />
        </>
      )}
    </div>
  );
}
