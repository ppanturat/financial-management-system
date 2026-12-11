"use client";

import { useCallback, useEffect, useEffectEvent, useState } from "react";

type Result<T> = { id: string; data: T | undefined; error: unknown };

/**
 * Loads data in the browser (the access token lives in memory, D12, so a server
 * component cannot call the API for the user).
 *
 * `key` must change whenever the inputs of `load` change (page, filter...).
 * While a new request runs, `data` keeps the last good result and `loading` is true.
 * A response that arrives after the key changed (or after unmount) is ignored.
 */
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, key: string) {
  const [reloads, setReloads] = useState(0);
  const [result, setResult] = useState<Result<T> | null>(null);
  const id = `${key}#${reloads}`;
  const run = useEffectEvent((signal: AbortSignal) => load(signal));

  useEffect(() => {
    const controller = new AbortController();
    run(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ id, data, error: null });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setResult((prev) => ({ id, data: prev?.data, error }));
      },
    );
    return () => controller.abort();
  }, [id]);

  const reload = useCallback(() => setReloads((n) => n + 1), []);
  const current = result?.id === id;
  return {
    data: result?.data,
    error: current ? result.error : null,
    loading: !current,
    reload,
  };
}
