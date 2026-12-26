import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import {
  FileUp,
  Menu,
  X,
  Sun,
  Moon,
  Search,
  CircleHelp,
  ChevronDown,
  Server,
  ArrowLeft,
  FolderLock,
  Archive as ArchiveIcon,
  ShieldCheck,
  Languages,
  Upload,
  Send,
  LockKeyhole,
} from "lucide-react";
import mark from "./mark.svg?inline";
import { I18nProvider, useI18n } from "./features/i18n/useI18n";
import { useUrlState, offline, desktop, preference } from "./features/app/hooks/useUrlState";
import { useArchive } from "./features/local/useArchive";
import { Dashboard } from "./features/local/Dashboard";
import { ArchiveDialog, HelpDialog } from "./features/local/ArchiveDialog";
import { Dialog } from "./features/local/ui";

const ServerWorkspace = offline
  ? null
  : lazy(() => import("./features/analyses/ServerWorkspace").then((m) => ({ default: m.ServerWorkspace })));
import { StudioProvider, type StoredDraft } from "./features/studio/session";
import { StudioPage } from "./features/studio/StudioPage";
import { groupFor, icons, useSections, type Group } from "./features/studio/navigation";
import { useLibraryGuard } from "./features/library/useLibraryGuard";
const DesktopLibrary = desktop ? lazy(() => import("./features/library/Library")) : null;
function Workspace({ navigation }: { navigation: ReturnType<typeof useUrlState> }) {
  const { page, go, analysisId, setAnalysisId } = navigation;
  const { locale, setLocale, L } = useI18n();
  const [dark, setDark] = useState(
    () =>
      (preference("theme") ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) ===
      "dark",
  );
  const [dialog, show] = useState<"open" | "help" | "privacy" | "chats" | "clear" | "menu" | null>(null);
  const [drag, dragging] = useState(false);
  const [saveError, setSaveError] = useState<string>();
  useEffect(() => {
    const failed = (e: Event) => setSaveError((e as CustomEvent<string>).detail || "");
    window.addEventListener("save-error", failed);
    return () => window.removeEventListener("save-error", failed);
  }, []);
  const [question, setQuestion] = useState<string>();
  useEffect(() => {
    if (page !== "library") setQuestion(undefined);
  }, [page]);
  const server = page === "server";
  const library = page === "library";
  const archive = useArchive(server || library);
  const { selection, load, loading, error, fatal } = archive;
  const drafts = useMemo(() => new Map<number, StoredDraft>(), [selection?.batch]);
  const info = selection?.info;
  const chat = info?.chats[info.index];
  const { labels: titles } = useSections();
  const group = groupFor(page);
  const common = ["overview", "activity", "people", "language", "compare", "messages"].includes(page);
  const close = () => show(null);
  const allChats = group === "account";
  const searchLabel = allChats
    ? L("Поиск по архиву", "Search archive")
    : L("Поиск сообщений", "Search messages");
  function quickSearch() {
    go(allChats ? "across" : "messages");
    requestAnimationFrame(() =>
      document.getElementById(allChats ? "across-search" : "message-search")?.focus(),
    );
  }
  const guard = useLibraryGuard(() => {
    close();
    setQuestion(undefined);
    if (selection?.library || loading) {
      archive.reset();
      go("library");
    }
  });
  function open(file?: File, index?: number, extra?: File[], fromLibrary = false) {
    close();
    go("overview");
    load(file, index, extra, fromLibrary);
  }
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        document.querySelector("dialog[open]") ||
        (e.target as Element)?.closest("input,select,textarea,[contenteditable]")
      )
        return;
      if (e.key === "/" && !server && !library) {
        e.preventDefault();
        quickSearch();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [navigation]);
  const entry = (id: Group) => {
    const Icon = icons[id];
    return (
      <button
        key={id}
        aria-current={group === id ? "page" : undefined}
        onClick={() => {
          close();
          go(id);
        }}
      >
        <Icon />
        {titles[id]}
      </button>
    );
  };
  const closeLabel = selection?.library
    ? L("Закрыть отчёт", "Close report")
    : L("Закрыть файл", "Close file");
  const importLabel = L("Открыть чат", "Open chat");
  const themeLabel = dark ? L("Светлая тема", "Light theme") : L("Тёмная тема", "Dark theme");
  const tools = (
    <>
      <button
        className="icon-button"
        onClick={() => {
          setDark(!dark);
          preference("theme", dark ? "light" : "dark");
        }}
        aria-label={themeLabel}
        title={themeLabel}
      >
        {dark ? <Sun /> : <Moon />}
      </button>
      <button
        className="locale"
        onClick={() => setLocale(locale === "ru" ? "en" : "ru")}
        aria-label={L("RU · Switch to English", "EN · Переключить на русский")}
        title={L("Switch to English", "Переключить на русский")}
      >
        <Languages />
        {locale.toUpperCase()}
      </button>
    </>
  );
  const sidebar = (
    <>
      <button className="btn main-action" onClick={() => show("open")}>
        <Upload />
        {importLabel}
      </button>
      <nav aria-label={L("Разделы", "Workspace")}>
        <div className="nav-gap" />
        {entry("overview")}
        {entry("people")}
        {entry("messages")}
        <hr />
        {entry("memories")}
        {entry("recap")}
        {entry("quiz")}
        <hr />
        {entry("account")}
        {desktop && entry("library")}
        {!offline && entry("server")}
      </nav>
      <div className="side-bottom">
        <button onClick={() => show("help")}>
          <CircleHelp />
          {L("Как это работает", "How it works")}
        </button>
        {!server && (
          <button className="privacy" onClick={() => show("privacy")}>
            <ShieldCheck />
            <span>
              <b>{L("Локальный режим", "Local mode")}</b>
              <small>{L("Файл остаётся у вас", "Files stay on your device")}</small>
            </span>
          </button>
        )}
        {info && !selection.demo && !server && !library && (
          <button onClick={() => show("clear")}>
            <X />
            {closeLabel}
          </button>
        )}
      </div>
    </>
  );
  return (
    <div
      className="app-shell"
      onDragOver={(e) => {
        if (!server && e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          dragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) dragging(false);
      }}
      onDrop={(e) => {
        if (server) return;
        e.preventDefault();
        dragging(false);
        const file = e.dataTransfer.files[0];
        if (file && !loading) open(file, undefined, Array.from(e.dataTransfer.files).slice(1));
      }}
    >
      <aside className="sidebar">
        <button className="brand" onClick={() => go("overview")}>
          <img width="32" height="32" src={mark} alt="" />
          Chat Analyzer
        </button>
        <div className="side-content">{sidebar}</div>
      </aside>
      <div className="workbench">
        <header className="topbar">
          <button
            className="icon-button menu-control"
            onClick={() => show("menu")}
            aria-label={L("Меню", "Menu")}
          >
            <Menu />
          </button>
          {library && info ? (
            <button className="scope return-report" onClick={() => go("overview")}>
              <ArrowLeft />
              <span>
                {selection?.demo
                  ? L("К демочату", "Back to demo")
                  : chat?.name || L("К отчёту", "Back to report")}
              </span>
            </button>
          ) : server || library ? (
            <div className="scope scope-label">
              {server ? <Server /> : <FolderLock />}
              <span>{server ? titles.server : L("На этом устройстве", "On this device")}</span>
            </div>
          ) : (
            <button className="scope" onClick={() => show("chats")}>
              {allChats ? <ArchiveIcon /> : <Send />}
              <span>
                {allChats
                  ? L("Открытые чаты", "Loaded chats") +
                    " · " +
                    (info?.chats.filter((c) => c.count).length || 0)
                  : chat?.name || "Chat Analyzer"}
              </span>
              {selection?.demo && <small>{L("Демо", "Demo")}</small>}
              <ChevronDown size={16} />
            </button>
          )}
          <div className="top-tools">
            {!server && !library && (
              <button
                className="quick-search"
                aria-label={searchLabel}
                aria-keyshortcuts="/"
                onClick={quickSearch}
              >
                <Search />
                <span>{searchLabel}</span>
                <kbd aria-hidden="true">/</kbd>
              </button>
            )}
            {desktop && guard.state === "open" && !library && (
              <button
                className="icon-button"
                aria-label={L("Заблокировать библиотеку", "Lock library")}
                title={L("Заблокировать библиотеку", "Lock library")}
                onClick={guard.lock}
              >
                <LockKeyhole />
              </button>
            )}
            <div className="desktop-tools">{tools}</div>
            <button
              className="icon-button menu-control"
              onClick={() => show("open")}
              aria-label={importLabel}
            >
              <FileUp />
            </button>
          </div>
        </header>
        <main className="canvas">
          {library && DesktopLibrary ? (
            <Suspense fallback={<p role="status">…</p>}>
              {guard.state === "locking" ? (
                <p role="status">{L("Блокируем библиотеку…", "Locking library…")}</p>
              ) : (
                <DesktopLibrary
                  initialQuestion={question}
                  open={(file) => open(file, undefined, undefined, true)}
                  lockVault={guard.lock}
                />
              )}
            </Suspense>
          ) : server && ServerWorkspace ? (
            <Suspense fallback={<p role="status">{L("Открываем отчёты…", "Loading reports…")}</p>}>
              <ServerWorkspace analysisId={analysisId} setAnalysisId={setAnalysisId} />
            </Suspense>
          ) : (
            <>
              {error && (
                <div className="alert" role="alert">
                  <span>
                    {
                      {
                        too_large: desktop
                          ? L(
                              "Архив не помещается в быстрый отчёт. Импортируйте его в библиотеку и выберите период.",
                              "This archive is too large to open directly. Import it into the library and select a date range.",
                            )
                          : L(
                              "Файл больше 128 МиБ или в нём слишком много уникальных слов. Выберите меньший период в Telegram.",
                              "Over 128 MiB or too many unique terms. Export a shorter period in Telegram.",
                            ),
                        json: L(
                          "Не удалось прочитать JSON. Выберите result.json из экспорта Telegram.",
                          "Invalid JSON. Choose result.json from a Telegram export.",
                        ),
                        schema: L(
                          "В файле нет списка сообщений Telegram. Проверьте формат экспорта.",
                          "No Telegram message list found. Check the export format.",
                        ),
                        empty: L(
                          "Нет сообщений с датой и содержимым. Выберите другой чат.",
                          "No dated messages with content. Choose another chat.",
                        ),
                        read: L(
                          "Не удалось открыть файл. Выберите его заново.",
                          "Cannot read file. Please choose it again.",
                        ),
                        unexpected: L(
                          "Не удалось обработать файл. Обновите страницу и попробуйте меньший файл.",
                          "Processing failed. Reload the page and try a smaller file.",
                        ),
                      }[error]
                    }
                  </span>
                  {fatal ? (
                    <button className="btn" onClick={() => location.reload()}>
                      {L("Обновить страницу", "Reload page")}
                    </button>
                  ) : (
                    <>
                      {desktop && error === "too_large" ? (
                        <button
                          className="btn"
                          onClick={() => {
                            archive.setError(undefined);
                            go("library");
                          }}
                        >
                          {L("В библиотеку", "Open library")}
                        </button>
                      ) : (
                        <button className="btn" onClick={() => show("open")}>
                          {L("Другой файл", "Choose file")}
                        </button>
                      )}
                      <button
                        className="icon-button"
                        aria-label={L("Закрыть", "Dismiss")}
                        onClick={() => archive.setError(undefined)}
                      >
                        <X />
                      </button>
                    </>
                  )}
                </div>
              )}
              {fatal ? null : loading || (!selection && !error) ? (
                <div className="pending" role="status">
                  {L("Читаем переписку…", "Reading chat…")}
                </div>
              ) : (
                selection && (
                  <StudioProvider
                    librarySearch={(value) => {
                      setQuestion(value);
                      go("library");
                    }}
                    drafts={drafts}
                    archive={archive}
                    selection={selection}
                    go={go}
                    key={selection.key}
                  >
                    {common ? (
                      <Dashboard
                        archive={archive}
                        selection={selection}
                        page={page}
                        title={titles[group]}
                        go={go}
                      />
                    ) : (
                      <StudioPage page={page} />
                    )}
                  </StudioProvider>
                )
              )}
            </>
          )}
        </main>
      </div>
      {dialog === "menu" && (
        <Dialog title={L("Меню", "Menu")} onClose={close} tools={tools}>
          <div className="mobile-nav">{sidebar}</div>
        </Dialog>
      )}
      {(dialog === "open" || dialog === "chats") && (
        <ArchiveDialog
          onClose={close}
          open={open}
          selection={selection}
          library={
            desktop
              ? () => {
                  close();
                  go("library");
                }
              : undefined
          }
          picker={dialog === "chats"}
          loading={loading}
        />
      )}
      {(dialog === "help" || dialog === "privacy") && (
        <HelpDialog privacy={dialog === "privacy"} onClose={close} />
      )}
      {dialog === "clear" && (
        <Dialog title={closeLabel + "?"} onClose={close}>
          <p>
            {selection?.library
              ? L(
                  "Черновик книги и закладки исчезнут. Переписка сохранится в библиотеке. Чтобы закрыть доступ, нажмите на замок вверху.",
                  "The book draft and bookmarks will be cleared. Your library stays open. Use the lock in the toolbar to lock it.",
                )
              : L(
                  "Черновики книг и закладки исчезнут. Исходные файлы останутся на устройстве.",
                  "Book drafts and bookmarks will be cleared. Your original files stay on this device.",
                )}
          </p>
          <button
            className="btn primary"
            onClick={() => {
              close();
              archive.reset();
              go("overview");
            }}
          >
            {closeLabel}
          </button>
        </Dialog>
      )}
      {saveError !== undefined && (
        <Dialog
          title={L("Не удалось сохранить файл", "Could not save the file")}
          onClose={() => setSaveError(undefined)}
        >
          <p>
            {saveError
              ? L("Оставьте расширение ", "Keep the file extension ") +
                saveError +
                L(" и попробуйте снова.", " and try again.")
              : L(
                  "Проверьте свободное место и доступ к папке. Попробуйте сохранить файл в другую папку.",
                  "Check the available space and folder permissions. Try saving to another folder.",
                )}
          </p>
          <button className="btn primary" onClick={() => setSaveError(undefined)}>
            {L("Понятно", "OK")}
          </button>
        </Dialog>
      )}
      {drag && (
        <div className="drop-overlay">
          <FileUp />
          {L("Отпустите JSON, чтобы открыть чат", "Drop JSON to open chat")}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const nav = useUrlState();
  return (
    <I18nProvider locale={nav.lang} setLocale={nav.setLang}>
      <Workspace navigation={nav} />
    </I18nProvider>
  );
}
