import { lazy, Suspense, useEffect, useState } from "react";
import {
  FileUp,
  Menu,
  X,
  Sun,
  Moon,
  Search,
  LayoutDashboard,
  Users,
  ChartNoAxesCombined,
  WholeWord,
  MessageCircleMore,
  Columns2,
  CircleHelp,
  ChevronDown,
  Server,
  ShieldCheck,
  Languages,
  Upload,
  Send,
} from "lucide-react";
import mark from "./mark.svg?inline";
import { I18nProvider, useI18n } from "./features/i18n/useI18n";
import { useUrlState, offline, preference, type Page } from "./features/app/hooks/useUrlState";
import { useArchive } from "./features/local/useArchive";
import { Dashboard } from "./features/local/Dashboard";
import { ArchiveDialog, HelpDialog } from "./features/local/ArchiveDialog";
import { Dialog } from "./features/local/ui";

const ServerWorkspace = offline
  ? null
  : lazy(() => import("./features/analyses/ServerWorkspace").then((m) => ({ default: m.ServerWorkspace })));
const icons = {
  overview: LayoutDashboard,
  activity: ChartNoAxesCombined,
  people: Users,
  language: WholeWord,
  messages: MessageCircleMore,
  compare: Columns2,
  server: Server,
};
function Workspace({ navigation }: { navigation: ReturnType<typeof useUrlState> }) {
  const { page, go, analysisId, setAnalysisId } = navigation;
  const { locale, setLocale, L } = useI18n();
  const [dark, setDark] = useState(() => preference("theme") === "dark");
  const [dialog, show] = useState<"open" | "help" | "chats" | "clear" | "menu" | null>(null);
  const [drag, dragging] = useState(false);
  const server = page === "server";
  const archive = useArchive(server);
  const { selection, load, loading, error, fatal } = archive;
  const info = selection?.info;
  const chat = info?.chats[info.index];
  const titles = {
    overview: L("Обзор", "Overview"),
    activity: L("Активность", "Activity"),
    people: L("Участники", "Participants"),
    language: L("Слова и медиа", "Words & media"),
    messages: L("Сообщения", "Messages"),
    compare: L("Сравнение", "Compare"),
    server: L("Серверные отчёты", "Server reports"),
  };
  const close = () => show(null);
  function open(file?: File, index?: number) {
    close();
    go("overview");
    load(file, index);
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
      if (e.key === "/" && !server) {
        e.preventDefault();
        go("messages");
        requestAnimationFrame(() => document.getElementById("message-search")?.focus());
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [navigation]);
  const entry = (id: Page) => {
    const Icon = icons[id];
    return (
      <button
        key={id}
        aria-current={page === id ? "page" : undefined}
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
        aria-label={L("Switch to English", "Переключить на русский")}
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
        <p>{L("Аналитика", "Analytics")}</p>
        {(["overview", "activity", "people", "language"] as Page[]).map(entry)}
        <p>{L("Инструменты", "Tools")}</p>
        {entry("messages")}
        {entry("compare")}
        {!offline && entry("server")}
      </nav>
      <div className="side-bottom">
        <button onClick={() => show("help")}>
          <CircleHelp />
          {L("Как это работает", "How it works")}
        </button>
        {!server && (
          <button className="privacy" onClick={() => show("help")}>
            <ShieldCheck />
            <span>
              <b>{L("Локальный режим", "Local mode")}</b>
              <small>{L("Файл остаётся у вас", "Files stay on your device")}</small>
            </span>
          </button>
        )}
        {info && !selection.demo && (
          <button onClick={() => show("clear")}>
            <X />
            {L("Закрыть файл", "Close file")}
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
        if (file && !loading) open(file);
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
          <button className="scope" onClick={() => (server ? go("server") : show("chats"))}>
            {server ? <Server /> : <Send />}
            <span>{server ? titles.server : chat?.name || "Chat Analyzer"}</span>
            {!server && selection?.demo && <small>{L("Демо", "Demo")}</small>}
            {!server && <ChevronDown size={16} />}
          </button>
          <div className="top-tools">
            {!server && (
              <button
                className="quick-search"
                aria-label={L("Найти сообщение", "Search messages")}
                onClick={() => {
                  go("messages");
                  requestAnimationFrame(() => document.getElementById("message-search")?.focus());
                }}
              >
                <Search />
                <span>{L("Поиск сообщений", "Search messages")}</span>
                <kbd>/</kbd>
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
          {server && ServerWorkspace ? (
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
                        too_large: L(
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
                      <button className="btn" onClick={() => show("open")}>
                        {L("Другой файл", "Choose file")}
                      </button>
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
                  <Dashboard
                    key={selection.key}
                    archive={archive}
                    selection={selection}
                    page={page}
                    title={titles[page]}
                    go={go}
                  />
                )
              )}
            </>
          )}
        </main>
      </div>
      {dialog === "menu" && (
        <Dialog title="Chat Analyzer" onClose={close}>
          <div className="mobile-nav">
            {sidebar}
            <div className="mobile-tools">{tools}</div>
          </div>
        </Dialog>
      )}
      {(dialog === "open" || dialog === "chats") && (
        <ArchiveDialog
          onClose={close}
          open={open}
          selection={selection}
          picker={dialog === "chats"}
          loading={loading}
        />
      )}
      {dialog === "help" && <HelpDialog onClose={close} />}
      {dialog === "clear" && (
        <Dialog title={L("Закрыть файл?", "Close file?")} onClose={close}>
          <p>
            {L(
              "В памяти останется только пример. Чтобы вернуться к этому чату, откройте файл ещё раз.",
              "Only the demo will remain. Reopen your file to see this chat again.",
            )}
          </p>
          <button className="btn primary" onClick={() => open()}>
            {L("Закрыть файл", "Close file")}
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
