'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SaveResult } from './actions';

export type AutosaveStatus = 'saved' | 'pending' | 'saving' | 'error' | 'conflict';

type Save<T> = (input: { expectedUpdatedAt: string; data: T }) => Promise<SaveResult>;

/**
 * Debounced, ordered autosave. One request is in flight at a time; the latest edit wins.
 * Each save carries the version it was based on, so a newer version saved elsewhere
 * stops autosave with a conflict instead of being overwritten.
 */
export function useAutosave<T>(save: Save<T>, initialVersion: string, delayMs = 800) {
  const [status, setStatus] = useState<AutosaveStatus>('saved');
  const version = useRef(initialVersion);
  const pending = useRef<{ data: T } | null>(null);
  const inFlight = useRef(false);
  const stopped = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (inFlight.current) return; // the running loop picks up the newest edit
    inFlight.current = true;
    // Send edits one at a time until none are waiting (typing during a save queues one more).
    while (pending.current && !stopped.current) {
      const { data } = pending.current;
      pending.current = null;
      setStatus('saving');
      let result: SaveResult;
      try {
        result = await save({ expectedUpdatedAt: version.current, data });
      } catch {
        result = { ok: false, error: 'Couldn’t save. Check your connection.' };
      }
      if (result.ok) {
        version.current = result.updatedAt;
        if (!pending.current) setStatus('saved');
      } else if (result.conflict) {
        stopped.current = true;
        setStatus('conflict');
      } else {
        // Keep the unsaved edit (unless a newer one arrived) so "Try again" can resend it.
        pending.current ??= { data };
        setStatus('error');
        break;
      }
    }
    inFlight.current = false;
  }, [save]);

  const change = useCallback(
    (data: T) => {
      if (stopped.current) return;
      pending.current = { data };
      setStatus('pending');
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), delayMs);
    },
    [flush, delayMs],
  );

  /** Another action (rename, archive) produced a new version of the same project. */
  const setVersion = useCallback((next: string) => {
    version.current = next;
  }, []);

  // Save straight away when the tab is hidden, and warn before leaving with unsaved edits.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flush();
    };
    const onLeave = (event: BeforeUnloadEvent) => {
      if (pending.current || inFlight.current) event.preventDefault();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onLeave);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onLeave);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [flush]);

  const currentVersion = useCallback(() => version.current, []);

  return { status, change, retry: flush, setVersion, currentVersion };
}
