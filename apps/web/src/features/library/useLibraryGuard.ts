import { useCallback, useEffect, useRef, useState } from "react";
import { desktop } from "../app/hooks/useUrlState";
import { request } from "./bridge";

// The sidecar has its own timeout. Also hide a report or modal left on screen,
// even if the last operation is still running or Windows has just resumed.
const idleMs = 15 * 60 * 1000;
export function useLibraryGuard(onLock: () => void) {
  const [state, set] = useState<"closed" | "open" | "locking">("closed");
  const latest = useRef(onLock);
  latest.current = onLock;
  const isLocking = useRef(false);
  const lock = useCallback(async () => {
    if (isLocking.current) return;
    isLocking.current = true;
    set("locking");
    latest.current();
    try {
      await request({ op: "lock" });
    } catch {
      /* A broken pipe also ends the session. A new worker starts locked. */
    } finally {
      isLocking.current = false;
      set("closed");
    }
  }, []);
  useEffect(() => {
    if (!desktop) return;
    const change = (e: Event) => {
      if (isLocking.current) return;
      if ((e as CustomEvent<boolean>).detail) set("open");
      else {
        if (state === "open") latest.current();
        set("closed");
      }
    };
    window.addEventListener("library-session", change);
    return () => window.removeEventListener("library-session", change);
  }, [state]);
  useEffect(() => {
    if (!desktop || state !== "open") return;
    let touched = Date.now(),
      last = touched,
      pending = false,
      disposed = false;
    const expired = () => {
      if (Date.now() - touched < idleMs) return false;
      void lock();
      return true;
    };
    const activity = () => {
      if (!expired()) touched = Date.now();
    };
    const events = ["pointerdown", "pointermove", "wheel", "keydown", "touchstart"];
    for (const name of events) window.addEventListener(name, activity, { passive: true, capture: true });
    document.addEventListener("visibilitychange", expired);
    window.addEventListener("focus", expired);
    const timer = window.setInterval(async () => {
      if (expired() || pending || last >= touched || Date.now() - last < 60000) return;
      pending = true;
      last = Date.now();
      const unlocked = await request<boolean>({ op: "active" }).catch(() => false);
      pending = false;
      if (!disposed && !unlocked) void lock();
    }, 5000);
    return () => {
      disposed = true;
      clearInterval(timer);
      for (const name of events) window.removeEventListener(name, activity, true);
      document.removeEventListener("visibilitychange", expired);
      window.removeEventListener("focus", expired);
    };
  }, [state, lock]);
  return { state, lock };
}
