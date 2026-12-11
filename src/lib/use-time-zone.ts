'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/**
 * The viewer's time zone. The server (and hydration) render in UTC, then React
 * re-renders with the browser's zone, so dates never mismatch during hydration.
 */
export function useTimeZone(): string {
  return useSyncExternalStore(
    subscribe,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => 'UTC',
  );
}
