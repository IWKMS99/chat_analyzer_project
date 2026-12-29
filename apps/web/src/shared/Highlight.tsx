import { fold } from "./message";

// Match the user's literal text. Keep the original spelling in the transcript.
export function Highlight({ value, query }: { value: string; query?: string }) {
  const term = fold(query?.trim() ?? "");
  if (!term) return <>{value}</>;
  const lower = fold(value);
  const parts = [];
  let pos = 0;
  while (parts.length < 160) {
    const at = lower.indexOf(term, pos);
    if (at === -1) break;
    parts.push(value.slice(pos, at), <mark key={at}>{value.slice(at, at + term.length)}</mark>);
    pos = at + term.length;
  }
  return (
    <>
      {parts}
      {value.slice(pos)}
    </>
  );
}
