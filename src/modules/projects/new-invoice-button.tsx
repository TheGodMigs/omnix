'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { SubmitButton } from '@/components/ui/submit-button';
import { createBlankInvoice, type ProjectActionResult } from './actions';

/** Starts a blank invoice project. At the plan limit it explains why and links to plans. */
export function NewInvoiceButton({
  atLimit,
  variant = 'primary',
}: {
  atLimit: boolean;
  variant?: 'primary' | 'secondary';
}) {
  const [state, action] = useActionState<ProjectActionResult | null>(
    () => createBlankInvoice(),
    null,
  );
  const failure = state && !state.ok ? state : null;
  const limitReached = atLimit || failure?.limitReached;

  return (
    <div className="flex flex-col items-start gap-2">
      <form action={action}>
        <SubmitButton disabled={atLimit} variant={variant} pendingLabel="Creating…">
          New invoice
        </SubmitButton>
      </form>
      {failure || atLimit ? (
        <p role={failure ? 'alert' : undefined} className="max-w-[48ch] text-sm text-fg-muted">
          {failure?.error ??
            'You’ve used all the saved projects on your plan. Delete one to make room, or compare plans to save more.'}{' '}
          {limitReached ? (
            <Link href="/app/billing" className="text-fg underline underline-offset-2">
              Compare plans
            </Link>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
