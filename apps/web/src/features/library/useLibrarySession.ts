import { useCallback, useEffect, useRef, useState } from "react";
import { interrupt, native, request, type ImportSummary, type Progress, type Status } from "./bridge";

export type Notice =
  | { type: "import"; summary: ImportSummary }
  | { type: "speech"; count: number; failed: number }
  | { type: "index"; count: number };

type JobContext = {
  setStatus: (status: Status) => void;
  notify: (notice: Notice) => void;
  refresh: () => Promise<void>;
  cancelled: () => boolean;
  report: (progress: Progress) => void;
};
export type RunTask = (task: (context: JobContext) => Promise<void>) => Promise<void>;

// One native operation at a time. The synchronous guard also catches double
// activation before React has painted the progress dialog.
export function useLibrarySession() {
  const [status, setStatus] = useState<Status>();
  const [busy, setBusy] = useState(false);
  const [progress, report] = useState<Progress>();
  const [error, fail] = useState("");
  const [notice, notify] = useState<Notice>();
  const running = useRef<AbortController>();
  const mounted = useRef(false);
  const dismiss = useCallback(() => {
    fail("");
    notify(undefined);
  }, []);
  const cancel = useCallback(() => {
    if (!running.current || running.current.signal.aborted) return;
    running.current.abort();
    void interrupt().catch(() => {});
  }, []);
  const run: RunTask = useCallback(
    async (task) => {
      if (running.current) return;
      const job = new AbortController();
      running.current = job;
      const cancelled = () => !mounted.current || job.signal.aborted;
      const refresh = async () => setStatus(await request({ op: "status" }));
      setBusy(true);
      report(undefined);
      dismiss();
      try {
        await task({ setStatus, refresh, notify, cancelled, report });
      } catch (cause) {
        const code = cause instanceof Error ? cause.message : String(cause);
        if (code === "locked" || code === "engine") {
          // Drop every child holding chat data before attempting to reconnect.
          setStatus(undefined);
          try {
            await refresh();
          } catch {
            // The retry button starts a clean status request.
          }
        }
        if (code !== "cancelled") fail(code);
      } finally {
        running.current = undefined;
        setBusy(false);
        report(undefined);
      }
    },
    [dismiss],
  );
  const retry = useCallback(() => run(({ refresh }) => refresh()), [run]);

  useEffect(() => {
    mounted.current = true;
    let disposed = false;
    let stop: (() => void) | undefined;
    native()
      ?.event.listen<Progress>("library-progress", ({ payload }) => {
        if (!disposed && running.current) report(payload);
      })
      .then((fn) => {
        if (disposed) fn();
        else stop = fn;
      })
      .catch(() => {
        /* Commands still work without incremental progress events. */
      });
    const timer = setTimeout(retry, 0);
    return () => {
      disposed = true;
      mounted.current = false;
      running.current?.abort();
      stop?.();
      clearTimeout(timer);
    };
  }, [retry]);
  return { status, run, busy, progress, cancel, error, notice, dismiss, retry };
}
export type Session = ReturnType<typeof useLibrarySession>;
