'use client';

import { useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { InvoiceGenerator, type InvoiceDraft } from '@/modules/tools';
import { saveProjectData } from './actions';
import { exportProject, type ProjectType } from './model';
import { ProjectActions } from './project-actions';
import { useAutosave, type AutosaveStatus } from './use-autosave';

export type EditorProject = {
  id: string;
  title: string;
  archived: boolean;
  updatedAt: string;
  type: ProjectType;
  schemaVersion: number;
  createdAt: string;
};

const STATUS_TEXT: Record<Exclude<AutosaveStatus, 'error' | 'conflict'>, string> = {
  saved: 'All changes saved',
  pending: 'Unsaved changes',
  saving: 'Saving…',
};

/** An invoice project: the invoice tool with autosave, plus project actions. */
export function ProjectEditor({ project, draft }: { project: EditorProject; draft: InvoiceDraft }) {
  const save = useCallback(
    (input: { expectedUpdatedAt: string; data: InvoiceDraft }) =>
      saveProjectData({ id: project.id, ...input }),
    [project.id],
  );
  const { status, change, retry, setVersion, currentVersion } = useAutosave(
    save,
    project.updatedAt,
  );

  // Export what is on screen, including edits autosave has not sent yet.
  const latest = useRef(draft);
  const onChange = useCallback(
    (next: InvoiceDraft) => {
      latest.current = next;
      change(next);
    },
    [change],
  );
  const getExport = useCallback(
    (title: string) =>
      exportProject({
        id: project.id,
        type: project.type,
        title,
        data: latest.current,
        schema_version: project.schemaVersion,
        archived_at: null,
        created_at: project.createdAt,
        updated_at: currentVersion(),
      }),
    [project.id, project.type, project.schemaVersion, project.createdAt, currentVersion],
  );

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <ProjectActions project={project} onVersion={setVersion} getExport={getExport} />
        <SaveStatus status={status} onRetry={retry} announce />
      </div>
      <InvoiceGenerator initial={draft} onDraftChange={onChange} />
      {/* Repeated below the form so it is visible while editing further down. */}
      <SaveStatus status={status} onRetry={retry} />
    </div>
  );
}

/** Autosave state. Only one copy is announced to screen readers. */
export function SaveStatus({
  status,
  onRetry,
  announce = false,
}: {
  status: AutosaveStatus;
  onRetry: () => Promise<void>;
  announce?: boolean;
}) {
  const live = (role: 'alert' | 'status') => (announce ? { role } : { 'aria-hidden': true });
  if (status === 'conflict') {
    return (
      <div {...live('alert')} className="flex flex-wrap items-center gap-3 text-sm text-danger">
        This project was changed in another tab or on another device, so autosave has stopped.
        Reload to get the latest version.
        <Button
          size="sm"
          variant="secondary"
          tabIndex={announce ? undefined : -1}
          onClick={() => window.location.reload()}
        >
          Reload
        </Button>
      </div>
    );
  }
  if (status === 'error') {
    return (
      <div {...live('alert')} className="flex flex-wrap items-center gap-3 text-sm text-danger">
        Your latest changes couldn’t be saved.
        <Button
          size="sm"
          variant="secondary"
          tabIndex={announce ? undefined : -1}
          onClick={() => void onRetry()}
        >
          Try again
        </Button>
      </div>
    );
  }
  return (
    <p {...live('status')} className="min-h-6 text-sm text-fg-muted">
      {STATUS_TEXT[status]}
    </p>
  );
}
