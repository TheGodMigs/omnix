'use client';

import { createContext, useCallback, useContext, useRef, type ReactNode } from 'react';

type ToolRuntime = {
  /** Max files per batch for the current plan (UI-only limit: local work costs nothing). */
  batchLimit: number;
  /** Call after a successful run; records activity once per page view when signed in. */
  reportUse: () => void;
};

const ToolRuntimeContext = createContext<ToolRuntime>({ batchLimit: 1, reportUse: () => {} });

export function ToolRuntimeProvider({
  batchLimit,
  onFirstUse,
  children,
}: {
  batchLimit: number;
  onFirstUse?: () => Promise<unknown>;
  children: ReactNode;
}) {
  const reported = useRef(false);
  const reportUse = useCallback(() => {
    if (reported.current || !onFirstUse) return;
    reported.current = true;
    // Best effort: a failed history write must never break the tool.
    onFirstUse().catch(() => {
      reported.current = false;
    });
  }, [onFirstUse]);

  return (
    <ToolRuntimeContext.Provider value={{ batchLimit, reportUse }}>
      {children}
    </ToolRuntimeContext.Provider>
  );
}

export function useToolRuntime(): ToolRuntime {
  return useContext(ToolRuntimeContext);
}
