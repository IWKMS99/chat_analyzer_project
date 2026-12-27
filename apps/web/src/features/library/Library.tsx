import { useState } from "react";
import { LockKeyhole, FolderPlus } from "lucide-react";
import { useFormat } from "../../shared/ui";
import { request, type Status } from "./bridge";
import { useLibrarySession, type Session } from "./useLibrarySession";
import { JobStatus } from "./JobStatus";
import { LibraryAccess } from "./LibraryAccess";
import { Models } from "./Models";
import { LibraryChats } from "./LibraryChats";
import { LibrarySearch } from "./LibrarySearch";
import type { SearchTab } from "./useLibrarySearch";
import "./library.css";

type View = "chats" | "models" | SearchTab;
type Props = { initialQuestion?: string; open: (file: File) => void; lockVault: () => void };
export default function Library(props: Props) {
  const { L } = useFormat();
  const session = useLibrarySession();
  const { status, error, retry } = session;
  if (!status)
    return (
      <>
        <h1>{L("Библиотека", "Library")}</h1>
        <JobStatus session={session} />
        {error && (
          <button className="btn" onClick={retry}>
            {L("Повторить", "Retry")}
          </button>
        )}
      </>
    );
  if (!status.unlocked) return <LibraryAccess session={session} status={status} />;
  return <Workspace key={status.number} {...props} session={session} status={status} />;
}

function Workspace({
  open,
  initialQuestion,
  lockVault,
  session,
  status,
}: Props & { session: Session; status: Status }) {
  const { L } = useFormat();
  const { run, dismiss } = session;
  const { chats } = status;
  const [tab, select] = useState<View>(initialQuestion === undefined ? "chats" : "search");
  const [question, setQuestion] = useState(initialQuestion);
  const [scope, setScope] = useState(0);
  const [importVersion, refreshDirectory] = useState(0);
  function navigate(view: View) {
    if (view === tab) return;
    dismiss();
    setQuestion(undefined);
    select(view);
  }
  const add = (target?: number) =>
    run(async ({ refresh, notify }) => {
      const summary = await request({ op: "import", target });
      await refresh();
      refreshDirectory((v) => v + 1);
      notify({ type: "import", summary });
    });
  const tabs: { key: View; title: string }[] = [
    { key: "chats", title: L("Чаты", "Chats") },
    { key: "search", title: L("Поиск", "Search") },
    { key: "voices", title: L("Голосовые", "Voice notes") },
    { key: "photos", title: L("Фото", "Photos") },
    { key: "models", title: L("Модели", "Models") },
  ];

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
            onClick={() => navigate(t.key)}
          >
            {t.title}
          </button>
        ))}
      </nav>
      <JobStatus session={session} />
      {tab === "chats" ? (
        <LibraryChats key={importVersion} run={run} chats={chats} open={open} add={add} />
      ) : tab === "models" ? (
        <Models
          models={status.models}
          install={(model, local) =>
            run(async ({ setStatus }) => setStatus(await request({ op: "install", model, local })))
          }
        />
      ) : (
        <LibrarySearch
          key={tab}
          tab={tab}
          run={run}
          status={status}
          initialQuestion={question}
          scope={chats.some((c) => c.id === scope) ? scope : 0}
          setScope={setScope}
          openModels={() => navigate("models")}
        />
      )}
    </div>
  );
}
