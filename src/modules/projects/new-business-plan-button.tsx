'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { SubmitButton } from '@/components/ui/submit-button';
import { createBlankBusinessPlan, type ProjectActionResult } from './actions';

/** Starts a blank business plan. At the plan limit it explains why and links to plans. */
export function NewBusinessPlanButton({
  atLimit,
  variant = 'primary',
}: {
  atLimit: boolean;
  variant?: 'primary' | 'secondary';
}) {
  const [state, action] = useActionState<ProjectActionResult | null>(
    () => createBlankBusinessPlan(),
    null,
  );
  const failure = state && !state.ok ? state : null;

  return (
    <div className="flex flex-col items-start gap-2">
      <form action={action}>
        <SubmitButton disabled={atLimit} variant={variant} pendingLabel="Creating…">
          New business plan
        </SubmitButton>
      </form>
      {failure ? (
        <p role="alert" className="max-w-[48ch] text-sm text-fg-muted">
          {failure.error}{' '}
          {failure.limitReached ? (
            <Link href="/app/billing" className="text-fg underline underline-offset-2">
              Compare plans
            </Link>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
