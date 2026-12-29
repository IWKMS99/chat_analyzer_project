import { useI18n } from "../i18n/useI18n";
import type { Page } from "../app/hooks/useUrlState";
import {
  LayoutDashboard,
  ListTree,
  Users,
  MessagesSquare,
  CalendarDays,
  GalleryVerticalEnd,
  Gamepad2,
  Archive,
  Server,
  FolderLock,
} from "lucide-react";

export const groups = {
  overview: ["overview", "activity", "compare"],
  conversations: ["conversations", "threads", "inquiries"],
  people: ["people", "duet", "network"],
  messages: ["messages", "links", "language", "voice"],
  memories: ["memories", "phrases", "book"],
  recap: ["recap", "awards"],
  quiz: ["quiz"],
  account: ["account", "across", "rooms"],
  library: ["library"],
  server: ["server"],
} as const;
export type Group = keyof typeof groups;
export const groupFor = (page: Page) =>
  (Object.keys(groups) as Group[]).find((g) => (groups[g] as readonly Page[]).includes(page)) || "overview";
export const icons = {
  overview: LayoutDashboard,
  conversations: ListTree,
  people: Users,
  messages: MessagesSquare,
  memories: CalendarDays,
  recap: GalleryVerticalEnd,
  quiz: Gamepad2,
  account: Archive,
  server: Server,
  library: FolderLock,
};
export function useSections() {
  const { L } = useI18n();
  const labels: Record<Group, string> = {
    conversations: L("Разговоры", "Discussions"),
    overview: L("Обзор", "Overview"),
    people: L("Участники", "Participants"),
    messages: L("Сообщения", "Messages"),
    memories: L("Воспоминания", "Memories"),
    recap: L("Итоги", "Recap"),
    quiz: L("Игры", "Games"),
    account: L("Весь архив", "All chats"),
    server: L("Серверные отчёты", "Server reports"),
    library: L("Библиотека", "Library"),
  };
  const tabs: Record<Page, string> = {
    ...labels,
    overview: L("Сводка", "Summary"),
    people: L("Рейтинг", "Ranking"),
    messages: L("Переписка", "Conversation"),
    conversations: L("По времени", "By time"),
    threads: L("Ветки ответов", "Threads"),
    inquiries: L("Вопросы", "Questions"),
    links: L("Ссылки", "Links"),
    activity: L("Активность", "Activity"),
    compare: L("Сравнение", "Compare"),
    duet: L("Вдвоём", "Two people"),
    network: L("Карта связей", "Reply map"),
    language: L("Слова", "Words"),
    voice: L("Голосовые", "Voice notes"),
    memories: L("Календарь", "Calendar"),
    phrases: L("Словарь чата", "Phrases"),
    book: L("Книга", "Book"),
    recap: L("Истории", "Stories"),
    awards: L("Номинации", "Awards"),
    account: L("Статистика", "Statistics"),
    across: L("Поиск по чатам", "Search chats"),
    rooms: L("Сравнить чаты", "Compare chats"),
  };
  return { labels, tabs };
}
export function Subnav({ page, go }: { page: Page; go: (page: Page) => void }) {
  const parent = groupFor(page);
  const { labels, tabs } = useSections();
  if (groups[parent].length === 1) return null;
  return (
    <nav className="subnav" aria-label={labels[parent]}>
      {groups[parent].map((id) => (
        <button key={id} onClick={() => go(id)} aria-current={page === id ? "page" : undefined}>
          {tabs[id]}
        </button>
      ))}
    </nav>
  );
}
