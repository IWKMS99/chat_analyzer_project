import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { FileUp } from "lucide-react";
import { I18nProvider, useI18n } from "./features/i18n/useI18n";
import { useUrlState, offline, desktop } from "./features/app/hooks/useUrlState";
import { useArchive } from "./features/local/useArchive";
import { Dashboard } from "./features/local/Dashboard";
import { WorkspaceNavigation } from "./features/app/WorkspaceNavigation";
import { WorkspaceDialogs, type WorkspaceDialog } from "./features/app/WorkspaceDialogs";
import { ImportAlert } from "./features/app/ImportAlert";
import { StudioProvider, type StoredDraft } from "./features/studio/session";
import { StudioPage } from "./features/studio/StudioPage";
import { groupFor, useSections } from "./features/studio/navigation";
import { useLibraryGuard } from "./features/library/useLibraryGuard";

const ServerWorkspace = offline
  ? null
  : lazy(() => import("./features/analyses/ServerWorkspace").then((m) => ({ default: m.ServerWorkspace })));

const DesktopLibrary = desktop ? lazy(() => import("./features/library/Library")) : null;
function Workspace({ navigation }: { navigation: ReturnType<typeof useUrlState> }) {
  const { page, go, analysisId, setAnalysisId } = navigation;

  const { L } = useI18n();
  const [dialog, show] = useState<WorkspaceDialog>(null);
  const [drag, dragging] = useState(false);
  const [question, setQuestion] = useState<string>();
  useEffect(() => {
    if (page !== "library") setQuestion(undefined);
  }, [page]);
  const server = page === "server";
  const library = page === "library";
  const archive = useArchive(server || library);
  const { selection, load, loading, error, fatal } = archive;
  const drafts = useMemo(
    () => (selection?.batch === undefined ? undefined : new Map<number, StoredDraft>()),
    [selection?.batch],
  );
  const { labels: titles } = useSections();
  const group = groupFor(page);
  const common = ["overview", "activity", "people", "language", "compare", "messages"].includes(page);
  const close = () => show(null);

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
      <WorkspaceNavigation
        page={page}
        go={go}
        selection={selection}
        show={show}
        menu={dialog === "menu"}
        lock={guard.state === "open" ? guard.lock : undefined}
      >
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
            <ImportAlert archive={archive} go={go} show={show} />
            {fatal ? null : loading || (!selection && !error) ? (
              <div className="pending" role="status">
                {L("Читаем переписку…", "Reading chat…")}
              </div>
            ) : (
              selection &&
              drafts && (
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
      </WorkspaceNavigation>
      <WorkspaceDialogs archive={archive} dialog={dialog} go={go} open={open} close={close} />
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
