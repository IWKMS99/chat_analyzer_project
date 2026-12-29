import { useCallback, useEffect, useRef, useState } from "react";
import WorkerFactory from "./worker?worker&inline";
import type { Filters, Info, Report, Request, Response, SearchOrder } from "./engine";
import { prepareInputs } from "./input";
import { demoFile } from "../../../fixtures/demo";

type Payload<T> = T extends unknown ? Omit<T, "seq"> : never;
type Input = Payload<Request>;
type Search = Extract<Response, { type: "search" }>;
export type Selection = { info: Info; demo: boolean; library?: boolean; batch: number; key: number };
export type Issue = Extract<Response, { type: "error" }>["code"];

export function useArchive(deferDemo: boolean) {
  const worker = useRef<Worker>();
  const seq = useRef(0);
  const [generation, restart] = useState(0);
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
    const transfer =
      input.type === "load"
        ? [input.file, ...(input.extra ?? [])].flatMap((file) => ("contents" in file ? [file.contents] : []))
        : [];
    try {
      client.postMessage({ ...input, seq: id }, transfer);
    } catch {
      client.removeEventListener("message", listener);
      setError("unexpected");
      setLoading(false);
    }
    return () => client.removeEventListener("message", listener);
  }, []);

  const load = useCallback(
    async (file?: File, index?: number, extra?: File[], library = false) => {
      const isDemo = index === undefined ? !file : !!selection?.demo;
      const ticket = ++opening.current;
      setError(undefined);
      setLoading(true);
      let request: Input;
      if (index === undefined) {
        const current = () => ticket === opening.current;
        const batch = await prepareInputs([file ?? demoFile(), ...(extra ?? [])], current);
        if (!current() || !batch) return;
        if (batch.error) {
          setError(batch.error);
          setLoading(false);
          return;
        }
        const [primary, ...others] = batch.files;
        request = { type: "load", file: primary, extra: others };
      } else request = { type: "select", index };
      send(request, (response) => {
        if (ticket !== opening.current || response.type !== "info") return;
        setLoading(false);
        setResult(undefined);
        setFilters({});
        setSelection({
          info: response.info,
          demo: isDemo,
          library: index === undefined ? library : selection?.library,
          batch: index === undefined ? ticket : (selection?.batch ?? ticket),
          key: ticket,
        });
      });
    },
    [send, selection?.demo, selection?.library, selection?.batch],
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
  }, [generation]);

  useEffect(() => {
    if (!deferDemo && !selection && !loading && !error && worker.current) {
      const timer = setTimeout(() => load(), 0);
      return () => clearTimeout(timer);
    }
  }, [selection, loading, error, deferDemo, load, generation]);

  useEffect(() => {
    if (!selection || loading) return;
    return send({ type: "report", filters }, (r) => {
      if (r.type === "report") setResult({ report: r.report, filters });
    });
  }, [filters, selection, send, loading]);
  const report = result?.filters === filters ? result.report : undefined;
  const reset = useCallback(() => {
    worker.current?.terminate();
    worker.current = undefined;
    opening.current++;
    setSelection(undefined);
    setResult(undefined);
    setFilters({});
    setLoading(false);
    setFatal(false);
    setError(undefined);
    restart((n) => n + 1);
  }, []);
  return { reset, selection, fatal, error, setError, load, loading, report, filters, setFilters, send };
}
export type Archive = ReturnType<typeof useArchive>;

export function useSearch(
  send: Archive["send"],
  filters: Filters,
  order: SearchOrder,
  offset: number,
  limit: number,
  saved?: string[],
) {
  const [page, setPage] = useState<Search>();
  useEffect(() => {
    setPage(undefined);
    const unsubscribe = send({ type: "search", filters, order, offset, limit, saved }, (r) => {
      if (r.type === "search") setPage(r);
    });
    return unsubscribe;
  }, [send, filters, order, offset, limit, saved]);
  return page;
}
