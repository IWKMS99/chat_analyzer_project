import { fold, type Chat, type Message } from "../../../shared/message";
import { URL as WEB_ADDRESS } from "../../../shared/statistics";
import type { Source } from "../shared";
import { quote } from "./replies";
import { LIST_SIZE } from "./talks";

function clean(raw: string) {
  let link = raw.replace(/[.,:;!?…"'«»“”<>]+$/u, "");
  const closing: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
  const end = link[link.length - 1];
  if (end && closing[end] && link.split(end).length > link.split(closing[end]).length)
    link = link.slice(0, -1);
  return link;
}

// Parse locally, without touching the network. Keep path, query and fragment:
// different timestamps, documents or invite tokens are different destinations.
export function urls(row: Message) {
  const text = [row.text, row.transcript].filter(Boolean).join(" ");
  const plain = text.match(WEB_ADDRESS);
  if (!plain && !row.links?.length) return [];
  const unique = new Map<string, string>();
  for (const link of [...(plain ?? []).map(clean), ...(row.links ?? [])]) {
    if (!/^(?:https?:\/\/|www\.|t\.me\/)/i.test(link) || /[\s\\\p{Cc}]/u.test(link)) continue;
    try {
      const url = new URL(/^https?:/i.test(link) ? link : "https://" + link);
      if (url.username || url.password || !url.hostname) continue;
      unique.set(url.href, url.hostname.replace(/^www\./, ""));
    } catch {
      /* Ignore invalid links embedded in otherwise valid messages. */
    }
  }
  return Array.from(unique, ([url, host]) => ({ url, host }));
}

type Link = { url: string; host: string; rows: number[] };
const cache = new WeakMap<Chat, Map<string, Link>>();
function linksFor(chat: Chat) {
  const current = cache.get(chat);
  if (current) return current;
  const links = new Map<string, Link>();
  chat.messages.forEach((row, i) => {
    for (const parsed of urls(row)) {
      const saved = links.get(parsed.url);
      if (saved) saved.rows.push(i);
      else links.set(parsed.url, { ...parsed, rows: [i] });
    }
  });
  cache.set(chat, links);
  return links;
}
export interface LinkQuery {
  query: string;
  host: string;
  offset: number;
  sort: "frequent" | "recent" | "first";
}
export function linkList({ chat }: Source, q: LinkQuery) {
  const search = fold(q.query.trim()),
    result: Link[] = [],
    counts = new Map<string, number>();
  for (const link of linksFor(chat).values()) {
    if (
      search &&
      !fold(link.url).includes(search) &&
      !link.rows.some((i) => {
        const row = chat.messages[i];
        return (
          fold(row.text).includes(search) ||
          fold(row.transcript || "").includes(search) ||
          fold(chat.names.get(row.person) ?? "").includes(search)
        );
      })
    )
      continue;
    counts.set(link.host, (counts.get(link.host) ?? 0) + 1);
    if (!q.host || q.host === link.host) result.push(link);
  }
  result.sort((a, b) =>
    q.sort === "first"
      ? a.rows[0] - b.rows[0]
      : (q.sort === "frequent" ? b.rows.length - a.rows.length : 0) ||
        b.rows[b.rows.length - 1] - a.rows[a.rows.length - 1],
  );
  const hosts = Array.from(counts, ([host, count]) => ({ host, count })).sort(
    (a, b) => b.count - a.count || a.host.localeCompare(b.host),
  );
  return {
    total: result.length,
    hosts: hosts.slice(0, 100),
    items: result.slice(q.offset, q.offset + LIST_SIZE).map(({ url, host, rows }) => {
      const first = chat.messages[rows[0]],
        last = chat.messages[rows[rows.length - 1]];
      return { url, host, count: rows.length, first: quote(chat, first), from: first.time, to: last.time };
    }),
  };
}
export function occurrences({ chat }: Source, q: { url: string; offset: number }) {
  const rows = linksFor(chat).get(q.url)?.rows ?? [];
  return {
    total: rows.length,
    items: rows
      .slice(q.offset, q.offset + LIST_SIZE)
      .map((i) => ({ ...quote(chat, chat.messages[i]), time: chat.messages[i].time })),
  };
}
