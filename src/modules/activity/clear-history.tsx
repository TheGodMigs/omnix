'use client';

import { useActionState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/form-message';
import { SubmitButton } from '@/components/ui/submit-button';
import { clearActivity, type ClearState } from './actions';

/** Clear-all with a native <dialog> confirmation (Escape and backdrop cancel). */
export function ClearHistory({ disabled }: { disabled: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action] = useActionState(
    async () => {
      const next = await clearActivity();
      dialog.current?.close();
      return next;
    },
    { status: 'idle' } satisfies ClearState,
  );

  return (
    <div className="flex flex-col items-start gap-3">
      <Button
        variant="secondary"
        size="sm"
        disabled={disabled}
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        Clear history
      </Button>
      {state.status !== 'idle' && state.message ? (
        <FormMessage tone={state.status === 'done' ? 'success' : 'error'}>
          {state.message}
        </FormMessage>
      ) : null}
      <dialog
        ref={dialog}
        aria-labelledby="clear-history-title"
        aria-describedby="clear-history-description"
        className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-lg border border-line bg-surface p-6 text-fg shadow-overlay backdrop:bg-canvas/70"
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <form action={action} className="flex flex-col gap-4">
          <h2 id="clear-history-title" className="text-lg font-semibold">
            Clear all activity?
          </h2>
          <p id="clear-history-description" className="text-sm text-fg-muted">
            This permanently deletes your activity history. Your favorites and account are not
            affected.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => dialog.current?.close()} autoFocus>
              Cancel
            </Button>
            <SubmitButton variant="danger" pendingLabel="Clearing…">
              Clear history
            </SubmitButton>
          </div>
        </form>
      </dialog>
    </div>
  );
}
