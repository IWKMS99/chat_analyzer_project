import { useCallback, useEffect, useRef, useState } from "react";
import WorkerFactory from "./worker?worker&inline";
import type { Filters, Info, Report, Request, Response } from "./engine";
import { demoFile } from "../../../fixtures/demo";

type Payload<T> = T extends unknown ? Omit<T, "seq"> : never;
type Input = Payload<Request>;
type Search = Extract<Response, { type: "search" }>;
export type Selection = { info: Info; demo: boolean; key: number };
export type Issue = Extract<Response, { type: "error" }>["code"];

export function useArchive(deferDemo: boolean) {
  const worker = useRef<Worker>();
  const seq = useRef(0);
  const [selection, setSelection] = useState<Selection>();
  const [filters, setFilters] = useState<Filters>({});
  const [fatal, setFatal] = useState(false);
  const [error, setError] = useState<Issue>();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ report: Report; filters: Filters }>();
  const opening = useRef(0);

  const send = useCallback((input: Input, receive: (response: Response) => void) => {
    const client = worker.current;
    if (!client) {
      setFatal(true);
      setError("unexpected");
      setLoading(false);
      return;
    }
    const id = ++seq.current;
    const generation = opening.current;
    function listener({ data }: MessageEvent<Response>) {
      if (data.seq !== id) return;
      client?.removeEventListener("message", listener);
      if (generation !== opening.current) return;
      if (data.type === "error") {
        if (input.type === "report") setResult(undefined);
        setError(data.code);
        setLoading(false);
      } else receive(data);
    }
    client.addEventListener("message", listener);
    client.postMessage({ ...input, seq: id });
    return () => client.removeEventListener("message", listener);
  }, []);

  const load = useCallback(
    (file?: File, index?: number) => {
      const isDemo = index === undefined ? !file : !!selection?.demo;
      const request: Input =
        index === undefined ? { type: "load", file: file ?? demoFile() } : { type: "select", index };
      const ticket = ++opening.current;
      setError(undefined);
      setLoading(true);
      send(request, (response) => {
        if (ticket !== opening.current || response.type !== "info") return;
        setLoading(false);
        setResult(undefined);
        setFilters({});
        setSelection({ info: response.info, demo: isDemo, key: ticket });
      });
    },
    [send, selection?.demo],
  );

  useEffect(() => {
    try {
      const client = (worker.current = new WorkerFactory());
      client.onerror = client.onmessageerror = () => {
        client.terminate();
        worker.current = undefined;
        setFatal(true);
        setError("unexpected");
        setLoading(false);
      };
      return () => client.terminate();
    } catch {
      setFatal(true);
      setError("unexpected");
    }
  }, []);

  useEffect(() => {
    if (!deferDemo && !selection && !loading && !error && worker.current) {
      const timer = setTimeout(() => load(), 0);
      return () => clearTimeout(timer);
    }
  }, [selection, loading, error, deferDemo, load]);

  useEffect(() => {
    if (!selection || loading) return;
    return send({ type: "report", filters }, (r) => {
      if (r.type === "report") setResult({ report: r.report, filters });
    });
  }, [filters, selection, send, loading]);
  const report = result?.filters === filters ? result.report : undefined;
  return { selection, fatal, error, setError, load, loading, report, filters, setFilters, send };
}
export type Archive = ReturnType<typeof useArchive>;

export function useSearch(
  send: Archive["send"],
  filters: Filters,
  oldest: boolean,
  offset: number,
  limit: number,
) {
  const [page, setPage] = useState<Search>();
  useEffect(() => {
    setPage(undefined);
    const unsubscribe = send({ type: "search", filters, oldest, offset, limit }, (r) => {
      if (r.type === "search") setPage(r);
    });
    return unsubscribe;
  }, [send, filters, oldest, offset, limit]);
  return page;
}
