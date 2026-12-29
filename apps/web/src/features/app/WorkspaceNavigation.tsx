import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  FolderOpen,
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
  LockKeyhole,
} from "lucide-react";
import mark from "../../mark.svg?inline";
import { Dialog } from "../../shared/ui";
import { useI18n } from "../i18n/useI18n";
import { groupFor, icons, useSections, type Group } from "../studio/navigation";
import type { Selection } from "../local/useArchive";
import { desktop, offline, preference, type Page } from "./hooks/useUrlState";
import type { WorkspaceDialog } from "./WorkspaceDialogs";

interface Props {
  page: Page;
  go: (page: Page) => void;
  selection?: Selection;
  show: (value: WorkspaceDialog) => void;
  menu: boolean;
  lock?: () => void;
  children: ReactNode;
}

function usePreferences() {
  const { locale, setLocale, L } = useI18n();
  const [dark, setDark] = useState(
    () =>
      (preference("theme") ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) ===
      "dark",
  );

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);

  const themeLabel = dark ? L("Светлая тема", "Light theme") : L("Тёмная тема", "Dark theme");

  return (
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
}
function Sidebar({ page, go, show, selection }: Pick<Props, "page" | "go" | "show" | "selection">) {
  const { L } = useI18n();
  const { labels: titles } = useSections();
  const group = groupFor(page);
  const server = page === "server",
    library = page === "library";
  const close = () => show(null);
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

  return (
    <>
      <button className="btn main-action" onClick={() => show("open")}>
        <FolderOpen />
        {importLabel}
      </button>
      <nav aria-label={L("Разделы", "Workspace")}>
        <div className="nav-gap" />
        {entry("overview")}
        {entry("conversations")}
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
          {L("Справка", "Help")}
        </button>
        {!server && (
          <button className="privacy" onClick={() => show("privacy")}>
            <ShieldCheck />
            {L("Приватность", "Privacy")}
          </button>
        )}
        {selection && !selection.demo && !server && !library && (
          <button onClick={() => show("clear")}>
            <X />
            {closeLabel}
          </button>
        )}
      </div>
    </>
  );
}
function Topbar({
  page,
  go,
  show,
  selection,
  lock,
  tools,
}: Omit<Props, "menu" | "children"> & { tools: ReactNode }) {
  const { L } = useI18n();
  const { labels: titles } = useSections();
  const group = groupFor(page);
  const info = selection?.info,
    chat = info?.chats[info.index];
  const server = page === "server",
    library = page === "library";
  const importLabel = L("Открыть чат", "Open chat");
  const allChats = group === "account";
  const Title = page === "quiz" ? "div" : "h1";
  const searchLabel = allChats
    ? L("Поиск по архиву", "Search archive")
    : L("Поиск сообщений", "Search messages");
  const quickSearch = useCallback(() => {
    const search = document.querySelector<HTMLInputElement>(
      '#discussion-search,#across-search,#message-search,.lookup input[type="search"]',
    );
    if (search?.offsetWidth) {
      search.focus();
      return;
    }
    go(allChats ? "across" : "messages");
    requestAnimationFrame(() =>
      document.getElementById(allChats ? "across-search" : "message-search")?.focus(),
    );
  }, [allChats, go]);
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
  }, [quickSearch, server, library]);

  return (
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
        <Title className="scope-title">
          <button className="scope" onClick={() => show("chats")}>
            {allChats && <ArchiveIcon />}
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
        </Title>
      )}
      <div className="top-tools">
        {!server &&
          !library &&
          ![
            "messages",
            "across",
            "phrases",
            "voice",
            "links",
            "conversations",
            "threads",
            "inquiries",
          ].includes(page) && (
            <button
              className="quick-search"
              aria-label={searchLabel}
              title={searchLabel + " (/)"}
              aria-keyshortcuts="/"
              onClick={quickSearch}
            >
              <Search />
              <span>{searchLabel}</span>
              <kbd aria-hidden="true">/</kbd>
            </button>
          )}
        {desktop && lock && !library && (
          <button
            className="icon-button"
            aria-label={L("Заблокировать библиотеку", "Lock library")}
            title={L("Заблокировать библиотеку", "Lock library")}
            onClick={lock}
          >
            <LockKeyhole />
          </button>
        )}
        <div className="desktop-tools">{tools}</div>
        <button
          className="icon-button menu-control"
          onClick={() => show("open")}
          aria-label={importLabel}
          title={importLabel}
        >
          <FolderOpen />
        </button>
      </div>
    </header>
  );
}
export function WorkspaceNavigation({ children, menu, ...props }: Props) {
  const { L } = useI18n();
  const { go, show } = props;
  const tools = usePreferences();
  const sidebar = <Sidebar {...props} />;
  return (
    <>
      <aside className="sidebar">
        <button className="brand" onClick={() => go("overview")}>
          <img width="32" height="32" src={mark} alt="" />
          Chat Analyzer
        </button>
        <div className="side-content">{sidebar}</div>
      </aside>

      <div className="workbench">
        <Topbar {...props} tools={tools} />
        <main className="canvas">{children}</main>
      </div>
      {menu && (
        <Dialog title={L("Меню", "Menu")} onClose={() => show(null)} tools={tools}>
          <div className="mobile-nav">{sidebar}</div>
        </Dialog>
      )}
    </>
  );
}
