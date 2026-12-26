import { useEffect, useRef, useState } from "react";
import {
  LockKeyhole,
  FolderPlus,
  FolderOpen,
  RefreshCcw,
  Search,
  Download,
  ArrowRight,
  ChevronLeft,
  Mic,
  Check,
  X,
  LibraryBig,
} from "lucide-react";
import { Dialog, Empty, Panel, useFormat, isoDay } from "../local/ui";
import {
  request,
  interrupt,
  loadSelection,
  native,
  modelLabels,
  stamp,
  summarize,
  srt,
  type Hit,
  type Media,
  type Status,
  type Stored,
  type Overview,
  type Progress,
  type Command,
} from "./bridge";
import { saveFile } from "../../download";
import { clock, ChartCursor, monthName, MonthAxis } from "../studio/session";
import { cut, monthEntries } from "../studio/shared";
import {
  SearchFilters,
  FilterToggle,
  emptySearch,
  filterCount,
  invalidRange,
  type SearchOptions,
} from "../studio/SearchFilters";
import { Directory } from "./Directory";
import "./library.css";

type Lang = ReturnType<typeof useFormat>["L"];
function feedback(code: string, L: Lang) {
  const messages: Record<string, string> = {
    locked: L("Сеанс завершён. Откройте библиотеку заново.", "Session expired. Unlock the library again."),
    weak: L("Нужно хотя бы 10 символов.", "Use at least 10 characters."),
    mismatch: L("Пароли не совпали.", "Passwords do not match."),
    password: L(
      "Проверьте пароль. Если он верный, база может быть повреждена.",
      "Check the password. If it is correct, the database may be damaged.",
    ),
    exists: L("Библиотека уже есть. Войдите по паролю.", "Library exists. Enter your password."),
    missing: L("Файл или запись недоступны.", "The file or record is unavailable."),
    invalid: L(
      "Выберите JSON из Telegram Desktop. Файл повреждён или имеет другой формат.",
      "Choose a valid Telegram Desktop JSON export.",
    ),
    empty: L("Здесь нет сообщений. Проверьте файл или период.", "No messages. Check the file or period."),
    one_chat: L("Для обновления выберите экспорт одного чата.", "Choose a single chat to update it."),
    wrong_account: L(
      "Этот чат сохранён для другого аккаунта. Создайте отдельную библиотеку для этой выгрузки.",
      "This chat belongs to another account. Use a separate library for this export.",
    ),
    wrong_chat: L(
      "Идентификатор указывает на другой чат. Откройте его как новый архив.",
      "Different chat ID. Import as a new archive.",
    ),
    range: L(
      "Для интерактивного отчёта выберите меньший период или меньше чатов. Общая статистика доступна здесь.",
      "Choose fewer dates or chats for the interactive view. Full statistics stay here.",
    ),
    model: L("Сначала загрузите модель в разделе «Модели».", "Please install the model in Models first."),
    model_load: L(
      "Не удалось открыть модель. Проверьте, что файлы доступны, и перезапустите приложение.",
      "The model could not be opened. Check the files and restart the app.",
    ),
    model_file: L("В папке нет всех нужных файлов.", "Some model files are missing from that folder."),
    network: L(
      "Не удалось скачать модель. Проверьте подключение или укажите папку с файлами.",
      "Could not download weights. Check the connection or select a local folder.",
    ),
    checksum: L(
      "Файлы отличаются от проверенной версии. Установите модель заново.",
      "Files failed verification. Reinstall the model.",
    ),
    media: L(
      "Вложения нет на прежнем месте. Повторно импортируйте JSON вместе с папками экспорта.",
      "File moved or missing. Import the JSON with its media folders again.",
    ),
    large_audio: L("Файл слишком большой для встроенного плеера.", "This file is too large for the player."),
    audio: L(
      "Не удалось прочитать звук. Проверьте, что файлы доступны.",
      "Could not decode these recordings. Check the media files.",
    ),
    storage: L(
      "Не удалось открыть файл или записать данные. Проверьте свободное место.",
      "Could not read or save the files. Check free disk space.",
    ),
    engine: L(
      "Служба библиотеки остановилась. Откройте библиотеку заново.",
      "Library engine stopped. Reopen the library.",
    ),
    resources: L(
      "Компоненты библиотеки не найдены. Переустановите приложение.",
      "Library components are missing. Reinstall the application.",
    ),
  };
  return (
    messages[code] ||
    L(
      "Не удалось выполнить действие. Проверьте файлы и повторите.",
      "Can't complete that action. Check the files and try again.",
    )
  );
}
type View = "chats" | "search" | "voices" | "photos" | "models";
type Props = { initialQuestion?: string; open: (file: File) => void; lockVault: () => void };
export default function Library({ open, lockVault, initialQuestion }: Props) {
  const { L, num, date, duration } = useFormat();
  const [status, sync] = useState<Status>(),
    [busy, busyNow] = useState(false),
    [progress, report] = useState<Progress>();
  const [error, fail] = useState(""),
    [note, say] = useState(""),
    [tab, select] = useState<View>(initialQuestion === undefined ? "chats" : "search");
  const [picked, mark] = useState<number[]>([]),
    [room, view] = useState<Stored[]>(),
    [confirm, remove] = useState<Stored>();
  const [rows, results] = useState<Hit[]>(),
    [context, read] = useState<{ hit: Hit; rows: Hit[] }>(),
    [file, play] = useState<{ hit: Hit; data: Media }>();
  const [scope, restrict] = useState(0),
    [q, edit] = useState(initialQuestion || ""),
    [semantic, useVector] = useState(initialQuestion !== undefined),
    [offset, skip] = useState(0);
  const [filters, filter] = useState(emptySearch),
    [expanded, toggle] = useState(false);
  function clearFilters() {
    filter(emptySearch);
    toggle(false);
  }
  const [locale, language] = useState(""),
    [model, recognizer] = useState("faster-whisper-small"),
    [summary, total] = useState<Overview>();
  const abort = useRef(false),
    active = useRef(true);
  const lock = () => {
    read(undefined);
    play(undefined);
    view(undefined);
    remove(undefined);
    results(undefined);
    edit("");
    clearFilters();
    mark([]);
    total(undefined);
    restrict(0);
    select("chats");
    sync((old) => old && { ...old, chats: [], unlocked: false });
  };
  const refresh = async () => {
    const s = await request<Status>({ op: "status" });
    if (active.current) sync(s);
    return s;
  };
  async function job(execute: () => Promise<unknown>) {
    if (busy) return;
    abort.current = false;
    busyNow(true);
    report(undefined);
    fail("");
    say("");
    try {
      return await execute();
    } catch (e) {
      const code = e instanceof Error ? e.message : String(e);
      if (code === "locked" || code === "engine") {
        lock();
        try {
          await refresh();
        } catch {}
      }
      if (code !== "cancelled") fail(feedback(code, L));
    } finally {
      busyNow(false);
      report(undefined);
    }
  }
  useEffect(() => {
    active.current = true;
    let off: (() => void) | undefined,
      cancelled = false;
    native()
      ?.event.listen<Progress>("library-progress", (event) => report(event.payload))
      .then((fn) => {
        if (cancelled) fn();
        else off = fn;
      })
      .catch(() => {});
    const timer = setTimeout(() => void job(refresh), 10);
    return () => {
      cancelled = true;
      active.current = false;
      abort.current = true;
      off?.();
      clearTimeout(timer);
    };
  }, []);
  const navigate = (v: View) => {
    fail("");
    say("");
    results(undefined);
    read(undefined);
    play(undefined);
    view(undefined);
    select(v);
    clearFilters();
    edit("");
    skip(0);
  };
  const chats = status?.chats || [];
  const title = (id: number) => chats.find((c) => c.id === id)?.name || "";
  const available = status?.models.filter((m) => m.ready) || [],
    hasSpeech = available.some((m) => m.id.startsWith("faster")),
    hasIndex = available.some((m) => m.id === "multilingual-e5-small");
  const speechModel = available.some((m) => m.id === model)
    ? model
    : available.find((m) => m.id.startsWith("faster"))?.id;
  const send = async (cmd: Command) => {
    const data = await request(cmd);
    await refresh();
    return data;
  };
  const add = (target?: number) =>
    job(async () => {
      const v = (await send({ op: "import", target })) as { read: number; skipped: number; added: number };
      const existing = v.read - v.skipped - v.added;
      say(
        [
          L("Добавлено сообщений", "Messages added") + " · " + num(v.added),
          existing > 0 && L("Уже в библиотеке", "Already in library") + " · " + num(existing),
          v.skipped > 0 && L("Пропущено", "Skipped") + " · " + num(v.skipped),
        ]
          .filter(Boolean)
          .join("   /   "),
      );
      mark([]);
      view(undefined);
    });
  const load = (items: Stored[], from = "", to = "") =>
    job(async () => {
      const f = await loadSelection(items, from, to, () => abort.current, report);
      if (active.current) open(f);
    });
  const runSearch = (v: View = tab, n = 0, chat = scope, query = q, options: SearchOptions = filters) =>
    job(async () => {
      const hit = await request<Hit[]>({
        op: "search",
        ...options,
        query: query.trim(),
        semantic: v === "search" && semantic,
        kind: v === "voices" ? "voice" : v === "photos" ? "photo" : options.kind || undefined,
        chat,
        offset: n,
      });
      results(hit);
      skip(n);
    });
  function index() {
    job(async () => {
      const n = (await send({ op: "index", chat: scope })) as number;
      say(L("Проиндексировано сообщений", "Indexed messages") + " · " + num(n));
    });
  }
  function speech(uid?: number) {
    play(undefined);
    job(async () => {
      const v = (await send({ op: "speech", chat: scope, model: speechModel, language: locale, uid })) as {
        count: number;
        failed: number;
      };
      say(
        L("Расшифровано", "Transcribed") +
          " · " +
          num(v.count) +
          "   " +
          L("Не удалось", "Failed") +
          " · " +
          num(v.failed),
      );
      results(
        await request<Hit[]>({
          op: "search",
          ...filters,
          chat: scope,
          offset,
          kind: "voice",
          query: q.trim(),
        }),
      );
    });
  }
  const phases: Record<string, string> = {
    reading: L("Чтение JSON", "Reading JSON"),
    summary: L("Считаем статистику", "Calculating summary"),
    search: L("Ищем по смыслу", "Searching by meaning"),
    open: L("Открываем чат", "Opening chat"),
    model: L("Установка модели", "Installing model"),
    import: L("Импорт", "Importing"),
    merging: L("Обновление", "Updating"),
    speech: L("Распознавание", "Transcribing"),
    index: L("Подготовка поиска", "Indexing"),
  };
  const message = progress ? phases[progress.phase] : L("Обработка…", "Working…");
  const controls = (
    <>
      {busy && (
        <Dialog
          className="busy-pane"
          onClose={() => {
            abort.current = true;
            void interrupt().catch(() => {});
          }}
          title={message}
        >
          <progress
            className="full-progress"
            aria-label={message}
            value={progress?.total ? Math.min(progress.done, progress.total) : undefined}
            max={progress?.total || 1}
          />
          {progress && (
            <small>
              {num(progress.done)}
              {progress.total ? " / " + num(progress.total) : ""}
            </small>
          )}
          <button
            className="btn"
            onClick={() => {
              abort.current = true;
              void interrupt().catch(() => {});
            }}
          >
            {L("Отменить", "Cancel")}
          </button>
        </Dialog>
      )}
      {error && (
        <div className="alert" role="alert">
          <span>{error}</span>
          <button className="icon-button" aria-label={L("Закрыть", "Dismiss")} onClick={() => fail("")}>
            <X />
          </button>
        </div>
      )}
      {note && (
        <p className="vault-notice" role="status">
          {note}
        </p>
      )}
    </>
  );
  if (!status)
    return (
      <>
        <h1>{L("Библиотека", "Library")}</h1>
        {controls}
        {error && (
          <button className="btn" onClick={() => job(refresh)}>
            {L("Повторить", "Retry")}
          </button>
        )}
      </>
    );
  if (!status.unlocked)
    return (
      <section className="panel unlock">
        <LockKeyhole size={32} />
        <h1>
          {status.exists
            ? L("Открыть библиотеку", "Unlock library")
            : L("Личная библиотека", "Personal library")}
        </h1>
        <p>
          {status.exists
            ? L(
                "Введите пароль. Библиотека блокируется через 15 минут бездействия.",
                "Enter your password. The library locks after 15 minutes of inactivity.",
              )
            : L(
                "Здесь можно хранить большие чаты, искать по смыслу и расшифровывать голосовые. База и поисковый индекс зашифрованы на этом устройстве.",
                "Store large archives, search by meaning and transcribe voice notes. Messages and search indexes live in an encrypted database on this device.",
              )}
        </p>
        {status.libraries.length > 0 && (
          <select
            className="field"
            aria-label={L("Выбор библиотеки", "Choose library")}
            value={status.number}
            disabled={busy}
            onChange={(e) => {
              const number = Number(e.target.value);
              job(async () => sync(await request<Status>({ op: "select", number })));
            }}
          >
            {status.libraries.map((n) => (
              <option key={n} value={n}>
                {L("Библиотека ", "Library ") + n}
              </option>
            ))}
            <option value={Math.max(...status.libraries) + 1}>{L("Новая библиотека", "New library")}</option>
          </select>
        )}
        <form
          key={status.number}
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const password = String(form.get("password") || "");
            if (!status.exists && form.get("repeat") !== password) {
              fail(feedback("mismatch", L));
              return;
            }
            e.currentTarget.reset();
            job(async () => sync(await request<Status>({ op: "unlock", password, create: !status.exists })));
          }}
        >
          <input
            type="hidden"
            name="username"
            value={"Chat Analyzer " + status.number}
            autoComplete="username"
          />
          <label className="form-label">
            {L("Пароль", "Password")}
            <input
              className="field"
              required
              name="password"
              autoComplete={status.exists ? "current-password" : "new-password"}
              type="password"
              maxLength={1024}
              minLength={status.exists ? 1 : 10}
            />
          </label>
          {!status.exists && (
            <>
              <label className="form-label">
                {L("Повторите пароль", "Repeat password")}
                <input
                  required
                  minLength={10}
                  maxLength={1024}
                  className="field"
                  autoComplete="new-password"
                  type="password"
                  name="repeat"
                />
              </label>
              <p className="note">
                {L(
                  "Минимум 10 символов. Без пароля доступ не восстановить. Храните исходную выгрузку отдельно.",
                  "At least 10 characters. No password recovery. Keep your original export separately.",
                )}
              </p>
            </>
          )}
          <button className="btn primary" disabled={busy}>
            {status.exists ? L("Войти", "Unlock") : L("Создать библиотеку", "Create library")}
          </button>
        </form>
        {controls}
      </section>
    );
  const scopeChats = chats.filter((c) => !scope || c.id === scope);
  const inspect = (items: Stored[]) =>
    job(async () => {
      const selected =
        items.length === chats.length
          ? {}
          : items.length === 1
            ? { chat: items[0].id }
            : { chats: items.map((c) => c.id) };
      const summary = await request<Overview>({ op: "overview", ...selected });
      if (!active.current || abort.current) return;
      total(summary);
      view(items);
      window.scrollTo(0, 0);
    });
  const tabs: { key: View; title: string }[] = [
    { key: "chats", title: L("Чаты", "Chats") },
    { key: "search", title: L("Поиск", "Search") },
    { key: "voices", title: L("Голосовые", "Voice notes") },
    { key: "photos", title: L("Фото", "Photos") },
    { key: "models", title: L("Модели", "Models") },
  ];
  const mediaKind = tab === "voices" || tab === "photos";
  return (
    <div className="vault">
      <header className="heading">
        <h1>
          {L("Библиотека", "Library")}
          {status.libraries.length > 1 ? " " + status.number : ""}
        </h1>
        <div className="actions">
          <button className="btn" onClick={lockVault}>
            <LockKeyhole />
            {L("Заблокировать", "Lock")}
          </button>
          {tab === "chats" && chats.length > 0 && (
            <button className="btn primary" onClick={() => add()}>
              <FolderPlus />
              {L("Импорт JSON", "Import JSON")}
            </button>
          )}
        </div>
      </header>
      <nav className="subnav">
        {tabs.map((t) => (
          <button
            key={t.key}
            aria-current={tab === t.key ? "page" : undefined}
            onClick={() => {
              navigate(t.key);
              if (t.key === "voices" || t.key === "photos") runSearch(t.key, 0, scope, "", emptySearch);
            }}
          >
            {t.title}
          </button>
        ))}
      </nav>
      {controls}
      {tab === "chats" && (
        <>
          {!chats.length ? (
            <section className="panel empty-library">
              <LibraryBig size={32} />
              <h2>{L("Здесь появятся сохранённые чаты", "Your saved chats will appear here")}</h2>
              <p>
                {L(
                  "Выберите result.json из Telegram Desktop. Для голоса и фото оставьте папки с вложениями рядом с файлом. Вложения останутся в исходной папке.",
                  "Import a Telegram Desktop result.json. Keep the export folders beside it for voice notes and photos. Attachments stay in their original location.",
                )}
              </p>
              <button className="btn primary" onClick={() => add()}>
                {L("Выбрать файл", "Choose file")}
              </button>
            </section>
          ) : room ? (
            <ChatRange
              room={room}
              summary={summary}
              open={(from, to) => load(room, from, to)}
              update={room.length === 1 ? () => add(room[0].id) : undefined}
              close={() => view(undefined)}
            />
          ) : (
            <Directory
              chats={chats}
              picked={picked}
              mark={mark}
              open={load}
              inspect={inspect}
              remove={remove}
            />
          )}
        </>
      )}
      {tab === "models" && (
        <Panel title={L("Локальные модели", "Local models")}>
          <p className="muted">
            {L(
              "Скачайте веса с Hugging Face или выберите папку с проверенными файлами. Поиск и распознавание работают на компьютере без отправки переписки и звука.",
              "Download weights from Hugging Face or load verified files from a folder. The models run on your computer. Neither text nor audio is sent.",
            )}
          </p>
          {status.models.map((m) => (
            <div className="model-row" key={m.id}>
              <div>
                <b>{modelLabels[m.id]}</b>
                <p>
                  {m.id.includes("e5")
                    ? L("Поиск по смыслу", "Semantic search")
                    : m.id.includes("tiny")
                      ? L("Быстрая расшифровка", "Faster transcription")
                      : L("Более точная расшифровка", "Higher accuracy transcription")}{" "}
                  · {Math.ceil(m.size / 1048576)} {L("МиБ", "MiB")}
                </p>
              </div>
              {m.ready ? (
                <span className="ready">
                  <Check />
                  {L("Установлена", "Installed")}
                </span>
              ) : (
                <button className="btn" onClick={() => job(() => send({ op: "install", model: m.id }))}>
                  <Download />
                  {L("Скачать", "Download")}
                </button>
              )}
              <button
                className="btn"
                onClick={() => job(() => send({ op: "install", local: true, model: m.id }))}
              >
                <FolderOpen />
                {L("Из папки", "From folder")}
              </button>
            </div>
          ))}
        </Panel>
      )}
      {(tab === "search" || mediaKind) && (
        <div className="stack">
          <form
            className="lookup"
            id="library-question"
            onSubmit={(e) => {
              e.preventDefault();
              if (!invalidRange(filters)) runSearch();
            }}
          >
            <label>
              <Search />
              <input
                className="field"
                type="search"
                aria-label={L("Запрос по библиотеке", "Library search")}
                placeholder={
                  mediaKind
                    ? L("По тексту или расшифровке", "Caption or transcript")
                    : semantic
                      ? L("Спросите о переписке", "Ask your archive")
                      : L("Слова из переписки", "Type words to match")
                }
                maxLength={512}
                value={q}
                onChange={(e) => {
                  edit(e.target.value);
                  results(undefined);
                  skip(0);
                }}
              />
            </label>
            <select
              className="field"
              aria-label={L("Чат", "Chat")}
              value={scope}
              onChange={(e) => {
                const id = +e.target.value;
                restrict(id);
                results(undefined);
                if (mediaKind && !invalidRange(filters)) runSearch(tab, 0, id);
              }}
            >
              <option value={0}>{L("Все чаты", "All chats")}</option>
              {chats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              className="btn primary"
              disabled={invalidRange(filters) || (tab === "search" && semantic && (!q.trim() || !hasIndex))}
            >
              {L("Найти", "Search")}
            </button>
          </form>
          <div className="account-filter query-row">
            <FilterToggle expanded={expanded} toggle={toggle} value={filters} />
            {filterCount(filters) > 0 && (
              <button
                className="go"
                onClick={() => {
                  filter(emptySearch);
                  results(undefined);
                  skip(0);
                  if (mediaKind) runSearch(tab, 0, scope, q, emptySearch);
                }}
              >
                {L("Сбросить", "Reset")}
              </button>
            )}
            {tab === "search" && (
              <>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={semantic}
                    onChange={(e) => {
                      useVector(e.target.checked);
                      results(undefined);
                    }}
                  />
                  {L("По смыслу", "Semantic search")}
                </label>
                {semantic &&
                  (hasIndex ? (
                    <>
                      <button className="btn" onClick={index}>
                        {L("Обновить индекс", "Update index")}
                      </button>
                      <small>
                        {L("В индексе", "Indexed")} · {num(scopeChats.reduce((n, c) => n + c.vectors, 0))}
                      </small>
                    </>
                  ) : (
                    <button className="go" onClick={() => navigate("models")}>
                      {L("Установить Multilingual E5", "Install Multilingual E5")} <ArrowRight size={16} />
                    </button>
                  ))}
              </>
            )}
          </div>
          <SearchFilters
            expanded={expanded}
            value={filters}
            change={(v) => {
              filter(v);
              results(undefined);
              skip(0);
            }}
            media={mediaKind}
            form="library-question"
          />
          {tab === "voices" && (
            <section className="panel voice-tools">
              <h2>{L("Распознавание голоса", "Speech recognition")}</h2>
              <div className="account-filter">
                <small>
                  {L("Файлов", "Files")} · {num(scopeChats.reduce((n, c) => n + c.linked, 0))}
                </small>
                <small>
                  {L("Расшифровок", "Transcripts")} · {num(scopeChats.reduce((n, c) => n + c.transcripts, 0))}
                </small>
                {hasSpeech ? (
                  <>
                    <select
                      aria-label={L("Модель", "Model")}
                      className="field"
                      value={speechModel}
                      onChange={(e) => recognizer(e.target.value)}
                    >
                      {available
                        .filter((m) => m.id.startsWith("faster"))
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {modelLabels[m.id]}
                          </option>
                        ))}
                    </select>
                    <select
                      aria-label={L("Язык записи", "Audio language")}
                      className="field"
                      value={locale}
                      onChange={(e) => language(e.target.value)}
                    >
                      <option value="">{L("Определить язык", "Detect language")}</option>
                      <option value="ru">Русский</option>
                      <option value="en">English</option>
                    </select>
                    <button
                      className="btn"
                      disabled={!scopeChats.some((c) => c.linked)}
                      onClick={() => speech()}
                    >
                      <Mic />
                      {L("Расшифровать новые", "Transcribe new")}
                    </button>
                  </>
                ) : (
                  <button className="go" onClick={() => navigate("models")}>
                    {L("Установить Whisper", "Install Whisper")}
                    <ArrowRight size={14} />
                  </button>
                )}
              </div>
              <p className="note">
                {L(
                  "Для расшифровки нужны голосовые из экспорта Telegram. Перед цитированием сверьте текст с записью.",
                  "Voice files from the Telegram export are required. Listen before quoting a transcription.",
                )}
              </p>
            </section>
          )}
          {rows && (
            <section className="panel library-results">
              {rows.slice(0, 40).map((hit) => (
                <button
                  className="hit"
                  key={hit.uid}
                  onClick={() =>
                    job(async () => {
                      if (mediaKind && hit.hasFile)
                        play({ hit, data: await request<Media>({ op: "media", uid: hit.uid }) });
                      else read({ hit, rows: await request<Hit[]>({ op: "context", uid: hit.uid }) });
                    })
                  }
                >
                  <header>
                    <strong>
                      {title(hit.chat)} · {hit.name}
                    </strong>
                    <time>
                      {date(hit.time, true)} · {clock(hit.time)}
                    </time>
                  </header>
                  <p>
                    {hit.kind === "voice"
                      ? L("Голосовое", "Voice") + " · " + duration(hit.duration) + "   "
                      : hit.kind === "photo"
                        ? L("Фото", "Photo") + "   "
                        : ""}
                    {cut(hit.text || hit.transcript, 420)}
                  </p>
                  {mediaKind && !hit.hasFile && (
                    <small>{L("Нет файла в выгрузке", "Missing media file")}</small>
                  )}
                </button>
              ))}
              {rows.length === 0 && (
                <Empty>
                  {semantic && !mediaKind && !scopeChats.some((c) => c.vectors > 0)
                    ? L(
                        "Сначала обновите индекс нужных чатов.",
                        "Update the index for the selected chats first.",
                      )
                    : L("Ничего не найдено.", "No matches.")}
                </Empty>
              )}
              {(offset > 0 || rows.length > 40) && (
                <div className="actions">
                  <button className="btn" disabled={offset === 0} onClick={() => runSearch(tab, offset - 40)}>
                    {L("Назад", "Previous")}
                  </button>
                  <button
                    className="btn"
                    disabled={rows.length <= 40}
                    onClick={() => runSearch(tab, offset + 40)}
                  >
                    {L("Дальше", "Next")}
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      )}
      {confirm && (
        <Dialog
          title={L("Убрать чат из библиотеки?", "Remove saved chat?")}
          onClose={() => remove(undefined)}
        >
          <strong>{confirm.name}</strong>
          <p>
            {L(
              "Удалятся записи и расшифровки из базы. Исходные файлы останутся на диске.",
              "The database entries and transcripts will be deleted. Original files stay on disk.",
            )}
          </p>
          <button
            className="btn danger"
            onClick={() => {
              remove(undefined);
              job(async () => {
                await send({ op: "remove", chat: confirm.id });
                restrict(0);
                mark([]);
              });
            }}
          >
            {L("Удалить из библиотеки", "Remove from library")}
          </button>
        </Dialog>
      )}
      {context && (
        <Dialog title={title(context.hit.chat)} className="context-popup" onClose={() => read(undefined)}>
          <div className="transcript">
            {context.rows.map((r) => (
              <article key={r.uid} className={r.uid === context.hit.uid ? "highlight" : ""}>
                <div className="line-heading">
                  <b>{r.name}</b>
                  <time>
                    {date(r.time, true)} · {clock(r.time)}
                  </time>
                </div>
                <p>{r.text || r.transcript || r.kind}</p>
                {r.hasFile && (
                  <button
                    className="go"
                    onClick={() =>
                      job(async () => {
                        read(undefined);
                        play({ hit: r, data: await request<Media>({ op: "media", uid: r.uid }) });
                      })
                    }
                  >
                    {L("Открыть вложение", "Open attachment")}
                  </button>
                )}
              </article>
            ))}
          </div>
        </Dialog>
      )}
      {file && (
        <Attachment
          hit={file.hit}
          media={file.data}
          close={() => play(undefined)}
          speech={hasSpeech ? () => speech(file.hit.uid) : undefined}
        />
      )}
    </div>
  );
}

function ChatRange({
  room: items,
  summary,
  open,
  close,
  update,
}: {
  room: Stored[];
  summary?: Overview;
  open: (from: string, to: string) => void;
  close: () => void;
  update?: () => void;
}) {
  const { L, num, locale, kinds, duration } = useFormat();
  const room = {
    name: items.length > 1 ? L("Сводка по чатам", "Chat summary") + " · " + num(items.length) : items[0].name,
    first: Math.min(...items.map((c) => c.first)),
    last: Math.max(...items.map((c) => c.last)),
    count: items.reduce((n, c) => n + c.count, 0),
  };
  const voice = items.reduce((n, c) => n + (c.seconds || 0), 0);
  const [from, start] = useState(isoDay(room.first)),
    [to, end] = useState(isoDay(room.last));
  const months = monthEntries(new Map((summary?.months || []).map((m) => [m.month, m])), (month) => ({
    month,
    count: 0,
  })).map(([, m]) => m);
  const max = Math.max(1, ...months.map((m) => m.count));
  const last = months.findIndex((m) => m.month === to.slice(0, 7));
  const oneMonth = from.slice(0, 7) === to.slice(0, 7);
  const all = from === isoDay(room.first) && to === isoDay(room.last);
  const emptyPeriod =
    !!summary &&
    !!from &&
    !!to &&
    from <= to &&
    !months.some((m) => m.count && m.month >= from.slice(0, 7) && m.month <= to.slice(0, 7));
  const selectMonth = (i: number) => {
    const m = months[i];
    if (!m) return;
    const next = new Date(Date.UTC(+m.month.slice(0, 4), +m.month.slice(5), 0));
    start(isoDay(Math.max(room.first, Date.parse(m.month + "-01"))));
    end(isoDay(Math.min(next.getTime(), room.last)));
  };
  return (
    <div className="stack">
      <section className="panel">
        <button className="go" onClick={close}>
          <ChevronLeft size={16} />
          {L("Все чаты", "All chats")}
        </button>
        <h2>{room.name}</h2>
        <dl className="vault-summary">
          <div>
            <dt>{L("Сообщения", "Messages")}</dt>
            <dd>{num(room.count)}</dd>
          </div>
          <div>
            <dt>{L("Авторы", "Authors")}</dt>
            <dd>{num(summary?.people || 0)}</dd>
          </div>
          <div>
            <dt>{L("Активные дни", "Active days")}</dt>
            <dd>{num(summary?.days || 0)}</dd>
          </div>
          {voice > 0 && (
            <div>
              <dt>{L("Голосовые", "Voice notes")}</dt>
              <dd>{duration(voice)}</dd>
            </div>
          )}
        </dl>
        {months.length > 1 && (
          <>
            <div className="account-bars" style={{ gap: Math.min(3, 140 / months.length) + "px" }}>
              {months.map((m, i) => (
                <span
                  key={m.month}
                  aria-hidden="true"
                  data-active={
                    all ||
                    (oneMonth && last === i) ||
                    (!oneMonth && from.slice(0, 7) <= m.month && to.slice(0, 7) >= m.month)
                  }
                >
                  <i style={{ height: m.count ? Math.max(1, (m.count / max) * 100) + "%" : 0 }} />
                </span>
              ))}
              <ChartCursor
                labels={months.map((m) => monthName(m.month, locale === "ru") + " · " + num(m.count))}
                index={Math.max(0, last)}
                change={selectMonth}
              />
            </div>
            <MonthAxis months={months.map((m) => m.month)} />
          </>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            open(from, to);
          }}
        >
          <div className="date-fields">
            <label>
              {L("С", "From")}
              <input
                type="date"
                required
                min={isoDay(room.first)}
                max={to || isoDay(room.last)}
                value={from}
                onChange={(e) => start(e.target.value)}
              />
            </label>
            <label>
              {L("По", "To")}
              <input
                type="date"
                required
                min={from || isoDay(room.first)}
                max={isoDay(room.last)}
                value={to}
                onChange={(e) => end(e.target.value)}
              />
            </label>
          </div>
          <div className="actions">
            <button className="btn primary" disabled={emptyPeriod}>
              {L("Открыть период", "Open period")}
            </button>
            {!all && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  start(isoDay(room.first));
                  end(isoDay(room.last));
                }}
              >
                {L("Всё время", "All time")}
              </button>
            )}
            {update && (
              <button type="button" className="btn" onClick={update}>
                <RefreshCcw />
                {L("Дополнить выгрузкой", "Merge export")}
              </button>
            )}
          </div>
        </form>
        <p className="note">
          {emptyPeriod
            ? L(
                "В этот период сообщений нет. Выберите другие даты.",
                "No messages in this period. Choose different dates.",
              )
            : L(
                "Для подробного отчёта выберите до 128 МиБ сообщений.",
                "For a detailed report, select up to 128 MiB of messages.",
              )}
        </p>
      </section>
      <div className="archive-grid">
        <Panel title={L("Авторы за всё время", "All-time authors")}>
          <div className="mini-stats">
            {summary?.top.map((p) => (
              <div key={p.person}>
                <span dir="auto">{p.name}</span>
                <b>{num(p.count)}</b>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title={L("Типы сообщений за всё время", "All-time message types")}>
          <div className="mini-stats">
            {Object.entries(summary?.media || {})
              .sort((a, b) => b[1] - a[1])
              .map(([kind, n]) => (
                <div key={kind}>
                  <span>{kinds[kind as keyof typeof kinds]}</span>
                  <b>{num(n)}</b>
                </div>
              ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function Attachment({
  hit,
  media,
  close,
  speech,
}: {
  hit: Hit;
  media: Media;
  close: () => void;
  speech?: (id: number) => void;
}) {
  const { L, date } = useFormat(),
    player = useRef<HTMLAudioElement>(null);
  const [query, search] = useState("");
  const seek = (time: number) => {
    if (!player.current) return;
    player.current.currentTime = time;
    void player.current.play().catch(() => {});
  };
  const summary = summarize(media.segments);
  return (
    <Dialog className="context-popup" title={hit.name + " · " + date(hit.time, true)} onClose={close}>
      {hit.kind === "photo" ? (
        <img className="library-photo" src={media.url} alt={hit.text || L("Фото", "Photo")} />
      ) : (
        <>
          <audio controls ref={player} src={media.url} preload="metadata" />
          {media.segments.length > 0 && (
            <>
              {media.segments.length > 3 && (
                <details className="explain">
                  <summary>{L("Ключевые фрагменты", "Key excerpts")}</summary>
                  {summary.selected.map((i) => (
                    <button className="seek" key={i} onClick={() => seek(media.segments[i].start)}>
                      <time>{stamp(media.segments[i].start)}</time>
                      <span>{media.segments[i].text}</span>
                    </button>
                  ))}
                </details>
              )}
              <div className="actions">
                {summary.topics.map((w) => (
                  <button key={w} className="topic" onClick={() => search(w)}>
                    {w}
                  </button>
                ))}
              </div>
              <input
                className="field"
                type="search"
                placeholder={L("Найти момент", "Find a moment")}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <div className="transcript-lines">
                {media.segments
                  .filter((s) => s.text.toLowerCase().includes(query.toLowerCase()))
                  .map((s, i) => (
                    <button className="seek" key={i} onClick={() => seek(s.start)}>
                      <time>{stamp(s.start)}</time>
                      <span>{s.text}</span>
                    </button>
                  ))}
              </div>
              <div className="actions">
                <button
                  className="btn"
                  onClick={() => saveFile("transcript.srt", srt(media.segments), "application/x-subrip")}
                >
                  <Download /> SRT
                </button>
                <button
                  className="btn"
                  onClick={() =>
                    saveFile(
                      "transcript.txt",
                      media.segments.map((s) => s.text).join("\n"),
                      "text/plain;charset=utf-8",
                    )
                  }
                >
                  <Download /> TXT
                </button>
              </div>
            </>
          )}
          {speech && (
            <button className="btn" onClick={() => speech(hit.uid)}>
              {media.segments.length
                ? L("Распознать заново", "Transcribe again")
                : L("Расшифровать", "Transcribe")}
            </button>
          )}
        </>
      )}
    </Dialog>
  );
}
