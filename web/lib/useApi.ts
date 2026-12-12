"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";

type State<T> = { path: string | null; data: T | null; error: string | null };

/**
 * Loads `path` and reloads on demand. The result is tied to the path it was
 * fetched for, so after the path changes the previous screen's data is never
 * returned for the new one (the review screen acts on it with single keys).
 */
export function useApi<T>(path: string | null) {
  const [state, setState] = useState<State<T>>({ path: null, data: null, error: null });
  const current = useRef(path);

  const load = useCallback(
    (p: string) =>
      api<T>(p).then(
        (data) => {
          if (current.current === p) setState({ path: p, data, error: null });
        },
        (e: unknown) => {
          const error = e instanceof Error ? e.message : "Eroare";
          if (current.current === p) setState((s) => ({ path: p, data: s.path === p ? s.data : null, error }));
        },
      ),
    [],
  );

  useEffect(() => {
    current.current = path;
    if (path) void load(path);
  }, [path, load]);

  const reload = useCallback(async () => {
    if (path) await load(path);
  }, [path, load]);

  const fresh = state.path === path;
  return {
    data: fresh ? state.data : null,
    error: fresh ? state.error : null,
    loading: Boolean(path) && !fresh,
    reload,
  };
}
