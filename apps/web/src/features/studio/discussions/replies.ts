import type { Chat, Message } from "../../../shared/message";
import { cut, moment, nameOf } from "../shared";

// IDs are only unique within one chat. The chronological index also gives us
// a total order for equal timestamps and prevents cycles in malformed exports.
function build(chat: Chat) {
  const rows = chat.messages;
  const positions = new Map<string, number>();
  const parent = new Int32Array(rows.length).fill(-1);
  const root = new Uint32Array(rows.length);
  const next = new Int32Array(rows.length).fill(-1);
  const last = new Uint32Array(rows.length);
  const size = new Uint32Array(rows.length);
  const answers = new Uint32Array(rows.length);
  const firstAnswer = new Int32Array(rows.length).fill(-1);
  for (let i = 0; i < rows.length; i++) {
    const m = rows[i];
    const target = m.replyId ? positions.get(m.replyId) : undefined;
    if (target !== undefined && !rows[target].generatedId) {
      parent[i] = target;
      const start = root[target];
      root[i] = start;
      next[last[start]] = i;
      if (rows[target].person !== m.person) {
        answers[target]++;
        if (firstAnswer[target] < 0) firstAnswer[target] = i;
      }
    } else root[i] = i;
    size[root[i]]++;
    last[root[i]] = i;
    positions.set(m.id, i);
  }
  return { positions, parent, root, next, last, size, answers, firstAnswer };
}

export type Replies = ReturnType<typeof build>;
const indexes = new WeakMap<Chat, Replies>();
export function replies(chat: Chat) {
  let index = indexes.get(chat);
  if (!index) {
    index = build(chat);
    indexes.set(chat, index);
  }
  return index;
}

export function quote(chat: Chat, m: Message) {
  return {
    id: m.id,
    name: nameOf(chat, m.person),
    text: cut(m.text.trim() || m.transcript || "", 104),
    kind: m.kind,
  };
}
export function line(chat: Chat, i: number) {
  const graph = replies(chat);
  const m = chat.messages[i],
    target = graph.parent[i];
  return {
    ...moment(chat, m),
    parent: target < 0 ? undefined : quote(chat, chat.messages[target]),
    answers: graph.answers[i],
  };
}
export function* thread(index: Replies, start: number) {
  for (let i = start; i >= 0; i = index.next[i]) yield i;
}
