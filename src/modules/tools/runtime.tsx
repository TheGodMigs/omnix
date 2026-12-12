'use client';

import { createContext, useCallback, useContext, useRef, type ReactNode } from 'react';

/** Result of saving tool output as a project; success navigates to the project instead. */
export type SaveAsProjectResult = { error: string; limitReached?: boolean } | undefined;

type ToolRuntime = {
  /** Max files per batch for the current plan (UI-only limit: local work costs nothing). */
  batchLimit: number;
  /** Call after a successful run; records activity once per page view when signed in. */
  reportUse: () => void;
  /** Present only for signed-in users: saves the tool's current work as a project. */
  saveAsProject?: (input: { type: 'invoice'; data: unknown }) => Promise<SaveAsProjectResult>;
};

const ToolRuntimeContext = createContext<ToolRuntime>({ batchLimit: 1, reportUse: () => {} });

export function ToolRuntimeProvider({
  batchLimit,
  onFirstUse,
  saveAsProject,
  children,
}: {
  batchLimit: number;
  onFirstUse?: () => Promise<unknown>;
  saveAsProject?: ToolRuntime['saveAsProject'];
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
    <ToolRuntimeContext.Provider value={{ batchLimit, reportUse, saveAsProject }}>
      {children}
    </ToolRuntimeContext.Provider>
  );
}

export function useToolRuntime(): ToolRuntime {
  return useContext(ToolRuntimeContext);
}
