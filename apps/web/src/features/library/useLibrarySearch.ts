import { useEffect, useState } from "react";
import { emptySearch, invalidRange, type SearchOptions } from "../../shared/SearchFilters";
import { request, type SearchQuery, type Status, type SpeechModel, type Hit, type Media } from "./bridge";
import type { RunTask } from "./useLibrarySession";

export type SearchTab = "search" | "voices" | "photos";
export type SearchProps = {
  tab: SearchTab;
  status: Status;
  run: RunTask;
  initialQuestion?: string;
  scope: number;
  setScope: (id: number) => void;
};
type ResultPage = { rows: Hit[]; offset: number };
type Preview = { hit: Hit; data: Media } | { hit: Hit; rows: Hit[] };

export function useLibrarySearch({ status, run, initialQuestion, tab, scope, setScope }: SearchProps) {
  const [q, edit] = useState(initialQuestion ?? "");
  const [semantic, setSemantic] = useState(initialQuestion !== undefined);
  const [filters, filter] = useState(emptySearch);
  const [expanded, toggle] = useState(false);
  const [page, results] = useState<ResultPage>();
  const [preview, show] = useState<Preview>();
  const [locale, language] = useState("");
  const [model, recognizer] = useState("faster-whisper-small");
  const [initialScope] = useState(scope);
  const kind = tab === "voices" ? "voice" : tab === "photos" ? "photo" : undefined;
  const mediaKind = !!kind;
  const scopeChats = status.chats.filter((c) => !scope || c.id === scope);
  const hasIndex = status.models.some((m) => m.ready && m.id === "multilingual-e5-small");
  const available = status.models.filter(
    (m): m is typeof m & { id: SpeechModel } => m.ready && m.id !== "multilingual-e5-small",
  );
  const speechModel = available.find((m) => m.id === model)?.id ?? available[0]?.id;
  const hasSpeech = !!speechModel;
  const disabled = invalidRange(filters) || (!mediaKind && semantic && (!q.trim() || !hasIndex));
  const query = (offset = 0, chat = scope, options: SearchOptions = filters): SearchQuery => ({
    ...options,
    chat,
    offset,
    kind: kind || options.kind || undefined,
    semantic: !mediaKind && semantic,
    query: q.trim(),
  });
  const lookup = async (args: SearchQuery) => {
    const rows = await request({ op: "search", ...args });
    results({ rows, offset: args.offset });
  };
  const search = (offset = 0) => {
    if (!disabled) void run(() => lookup(query(offset)));
  };
  // Media tabs open on the most recent files. The parent remounts by tab.
  useEffect(() => {
    if (!kind) return;
    const timer = setTimeout(
      () =>
        void run(async ({ cancelled }) => {
          const rows = await request({ op: "search", chat: initialScope, offset: 0, query: "", kind });
          if (!cancelled()) results({ rows, offset: 0 });
        }),
      0,
    );
    return () => clearTimeout(timer);
  }, [kind, initialScope, run]);

  function setFilters(options: SearchOptions) {
    filter(options);
    results(undefined);
  }
  function reset() {
    setFilters(emptySearch);
    if (mediaKind) void run(() => lookup(query(0, scope, emptySearch)));
  }
  function changeScope(id: number) {
    setScope(id);
    results(undefined);
    if (mediaKind && !disabled) void run(() => lookup(query(0, id)));
  }
  function changeQuery(value: string) {
    edit(value);
    results(undefined);
  }
  function changeMode(value: boolean) {
    setSemantic(value);
    results(undefined);
  }
  function index() {
    void run(async ({ refresh, notify }) => {
      const count = await request({ op: "index", chat: scope });
      await refresh();
      results(undefined);
      notify({ type: "index", count });
    });
  }
  function speech(uid?: number) {
    if (!speechModel) return;
    show(undefined);
    void run(async ({ refresh, notify }) => {
      const counts = await request({ op: "speech", chat: scope, model: speechModel, language: locale, uid });
      await refresh();
      notify({ type: "speech", ...counts });
      if (!disabled) await lookup(query(page?.offset));
    });
  }
  function inspect(hit: Hit, attachment = false) {
    show(undefined);
    void run(async ({ cancelled }) => {
      const data =
        hit.hasFile && (mediaKind || attachment)
          ? { hit, data: await request({ op: "media", uid: hit.uid }) }
          : { hit, rows: await request({ op: "context", uid: hit.uid }) };
      if (!cancelled()) show(data);
    });
  }
  return {
    q,
    changeQuery,
    semantic,
    changeMode,
    filters,
    setFilters,
    expanded,
    toggle,
    reset,
    page,
    preview,
    close: () => show(undefined),
    locale,
    language,
    recognizer,
    speechModel,
    hasSpeech,
    available,
    scope,
    scopeChats,
    changeScope,
    hasIndex,
    disabled,
    mediaKind,
    search,
    index,
    speech,
    inspect,
  };
}

export type LibraryQuery = ReturnType<typeof useLibrarySearch>;
