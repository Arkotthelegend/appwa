import { useCallback, useEffect, useRef, useState } from 'react';
import { api, message } from './api';

export function useWorkspaceResource<T>(
  path: string,
  scope: string | undefined,
  active: boolean,
  lifetime: number,
  pollIntervalMs?: number,
) {
  const [result, setResult] = useState<{ scope: string; data?: T; error?: string; loadedAt?: number }>();
  const lastSuccess = useRef<{ scope: string; at: number }>(undefined);
  const pending = useRef<{ controller: AbortController; scope: string; promise: Promise<void> }>(undefined);

  const load = useCallback((force = false): Promise<void> => {
    if (scope === undefined) return Promise.resolve();
    const current = pending.current;
    if (!force && current?.scope === scope) return current.promise;
    const cached = lastSuccess.current;
    if (!force && cached?.scope === scope && Date.now() - cached.at < lifetime) return Promise.resolve();
    current?.controller.abort();
    const controller = new AbortController();
    const promise = api<T>(path, { signal: controller.signal })
      .then(data => {
        if (controller.signal.aborted) return;
        const at = Date.now();
        lastSuccess.current = { scope, at };
        setResult({ scope, data, loadedAt: at });
      })
      .catch(error => {
        if (controller.signal.aborted) return;
        setResult(previous => ({
          scope,
          data: previous?.scope === scope ? previous.data : undefined,
          loadedAt: previous?.scope === scope ? previous.loadedAt : undefined,
          error: message(error),
        }));
        throw error;
      }).finally(() => {
        if (pending.current?.controller === controller) pending.current = undefined;
      });
    pending.current = { controller, scope, promise };
    return promise;
  }, [path, scope, lifetime]);

  useEffect(() => () => {
    pending.current?.controller.abort();
    pending.current = undefined;
  }, [scope]);

  useEffect(() => {
    if (!active) return;
    const refresh = () => {
      if (document.visibilityState === 'visible') {
        void load().catch(() => { /* Stored by load for this desk. */ });
      }
    };
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const timer = pollIntervalMs && pollIntervalMs > 0
      ? window.setInterval(refresh, pollIntervalMs)
      : undefined;
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [active, load, pollIntervalMs]);

  function invalidate() {
    lastSuccess.current = undefined;
    pending.current?.controller.abort();
    pending.current = undefined;
  }

  const visible = result?.scope === scope ? result : undefined;
  return { data: visible?.data, error: visible?.error, loadedAt: visible?.loadedAt, invalidate, load };
}
