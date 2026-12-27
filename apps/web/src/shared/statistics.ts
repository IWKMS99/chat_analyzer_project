// Word totals include short/function words. The ranking excludes common
// Russian and English function words and long identifiers. Never split links
// into spurious terms like "https", "com" or a URL's query parameters.
export const STOP_WORDS = new Set(
  (
    "и а но или что чтобы как так тут это этот эта эти его её ее их нас мне меня тебе тебя " +
    "уже для тоже есть если вот ещё еще про при быть было был была где когда там кто чего " +
    "кто-то просто тогда все всё они мы вы он она без над под вам нам чем из по на не " +
    "the and for are you that with this from not have was but they your can will our " +
    "there about just what when how who would were has had him her into out it's i'm"
  ).split(" "),
);
export const WORD = /\p{L}[\p{L}\p{M}\p{Nd}]*(?:[-'’]\p{L}[\p{L}\p{M}\p{Nd}]*)*/gu;
export const URL = /(?:https?:\/\/|www\.|t\.me\/)\S+/giu;

export function medianSeconds(values: number[]) {
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  const left = Math.floor((values.length - 1) / 2);
  const right = Math.floor(values.length / 2);
  return (values[left] + values[right]) / 2000;
}

// Keep only the head of long rankings, preserving source order for ties.
export function top<T extends { count: number }>(items: Iterable<T>, size: number): T[] {
  const leaders: T[] = [];
  for (const item of items) {
    if (leaders.length === size && item.count <= leaders[size - 1].count) continue;
    let pos = leaders.length;
    while (pos > 0 && leaders[pos - 1].count < item.count) pos--;
    leaders.splice(pos, 0, item);
    if (leaders.length > size) leaders.pop();
  }
  return leaders;
}
