'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { downloadBlob } from '@/lib/download';
import {
  deleteProject,
  duplicateProject,
  renameProject,
  setProjectArchived,
  type ProjectActionResult,
} from './actions';
import { PROJECT_TYPES } from './model';
import type { EditorProject } from './project-editor';

const DIALOG =
  'm-auto w-[min(26rem,calc(100vw-2rem))] rounded-lg border border-line bg-surface p-6 text-fg shadow-overlay backdrop:bg-canvas/70';

const fileName = (title: string) =>
  `${
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'project'
  }.json`;

/** Rename, duplicate, archive, export and delete for one project. */
export function ProjectActions({
  project,
  onVersion,
  getExport,
}: {
  project: EditorProject;
  onVersion: (updatedAt: string) => void;
  getExport: (title: string) => unknown;
}) {
  const router = useRouter();
  const renameDialog = useRef<HTMLDialogElement>(null);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(project.title);
  const [draftTitle, setDraftTitle] = useState(project.title);
  const [archived, setArchived] = useState(project.archived);
  const [failure, setFailure] = useState<{ error: string; limitReached?: boolean } | null>(null);
  const [renameError, setRenameError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();

  const run = (action: () => Promise<ProjectActionResult>, after?: () => void) => {
    setFailure(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setFailure(result);
        return;
      }
      if (result.updatedAt) onVersion(result.updatedAt);
      after?.();
      router.refresh();
    });
  };

  const submitRename = (event: FormEvent) => {
    event.preventDefault();
    setRenameError(undefined);
    startTransition(async () => {
      const result = await renameProject({ id: project.id, title: draftTitle });
      if (!result.ok) {
        setRenameError(result.error);
        return;
      }
      if (result.updatedAt) onVersion(result.updatedAt);
      setTitle(draftTitle.trim());
      renameDialog.current?.close();
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="label">
            {PROJECT_TYPES[project.type].label}
            {archived ? ' · Archived' : ''}
          </p>
          <h1 className="text-3xl font-semibold break-words">{title}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            aria-haspopup="dialog"
            disabled={pending}
            onClick={() => {
              setDraftTitle(title);
              setRenameError(undefined);
              renameDialog.current?.showModal();
            }}
          >
            Rename
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={pending}
            onClick={() => run(() => duplicateProject(project.id))}
          >
            Duplicate
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={pending}
            onClick={() =>
              run(
                () => setProjectArchived({ id: project.id, archived: !archived }),
                () => setArchived(!archived),
              )
            }
          >
            {archived ? 'Restore' : 'Archive'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              downloadBlob(
                new Blob([JSON.stringify(getExport(title), null, 2)], { type: 'application/json' }),
                fileName(title),
              )
            }
          >
            Export JSON
          </Button>
          <Button
            variant="secondary"
            size="sm"
            aria-haspopup="dialog"
            disabled={pending}
            onClick={() => deleteDialog.current?.showModal()}
          >
            Delete
          </Button>
        </div>
      </div>

      {failure ? (
        <p role="alert" className="text-sm text-danger">
          {failure.error}{' '}
          {failure.limitReached ? (
            <Link href="/app/billing" className="underline underline-offset-2">
              Compare plans
            </Link>
          ) : null}
        </p>
      ) : null}

      <dialog
        ref={renameDialog}
        aria-labelledby="rename-project-title"
        className={DIALOG}
        onClick={(event) => {
          if (event.target === event.currentTarget) renameDialog.current?.close();
        }}
      >
        <form onSubmit={submitRename} className="flex flex-col gap-4">
          <h2 id="rename-project-title" className="text-lg font-semibold">
            Rename project
          </h2>
          <TextField
            label="Project name"
            value={draftTitle}
            maxLength={200}
            required
            onChange={(event) => setDraftTitle(event.target.value)}
            error={renameError}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => renameDialog.current?.close()}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </form>
      </dialog>

      <dialog
        ref={deleteDialog}
        aria-labelledby="delete-project-title"
        aria-describedby="delete-project-description"
        className={DIALOG}
        onClick={(event) => {
          if (event.target === event.currentTarget) deleteDialog.current?.close();
        }}
      >
        <div className="flex flex-col gap-4">
          <h2 id="delete-project-title" className="text-lg font-semibold">
            Delete this project?
          </h2>
          <p id="delete-project-description" className="text-sm text-fg-muted">
            “{title}” will be permanently deleted. This can’t be undone. To keep it out of the way
            instead, archive it.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => deleteDialog.current?.close()} autoFocus>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={pending}
              onClick={() => {
                // Close first so an error message below the actions is visible.
                deleteDialog.current?.close();
                run(() => deleteProject(project.id));
              }}
            >
              {pending ? 'Deleting…' : 'Delete project'}
            </Button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
