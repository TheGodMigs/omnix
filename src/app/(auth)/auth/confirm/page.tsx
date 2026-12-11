import type { Metadata } from 'next';
import Link from 'next/link';
import { FormMessage } from '@/components/ui/form-message';
import { SubmitButton } from '@/components/ui/submit-button';
import { AuthCard, confirmLinkSchema, verifyEmailLink } from '@/modules/auth';

export const metadata: Metadata = { title: 'Confirm', robots: { index: false } };

const COPY = {
  email: { title: 'Confirm your email', button: 'Confirm email and continue' },
  email_change: { title: 'Confirm your new email', button: 'Confirm new email' },
  recovery: { title: 'Reset your password', button: 'Continue to choose a password' },
} as const;

/**
 * Landing page for email links. The one-time token is only used when the person
 * presses the button (a POST), so mail scanners that prefetch links can't burn it.
 */
export default async function ConfirmPage({ searchParams }: PageProps<'/auth/confirm'>) {
  const params = await searchParams;
  const parsed = confirmLinkSchema.safeParse({
    token_hash: params.token_hash,
    type: params.type,
    next: params.next,
  });

  if (!parsed.success) {
    return (
      <AuthCard title="This link isn’t valid">
        <div className="flex flex-col gap-4">
          <FormMessage tone="error">
            The link is incomplete or has been changed. Request a new one.
          </FormMessage>
          <Link href="/sign-in" className="text-sm text-fg underline underline-offset-4">
            Back to sign in
          </Link>
        </div>
      </AuthCard>
    );
  }

  const copy = COPY[parsed.data.type];
  return (
    <AuthCard title={copy.title}>
      <form action={verifyEmailLink} className="flex flex-col gap-4">
        <input type="hidden" name="token_hash" value={parsed.data.token_hash} />
        <input type="hidden" name="type" value={parsed.data.type} />
        {parsed.data.next ? <input type="hidden" name="next" value={parsed.data.next} /> : null}
        <SubmitButton pendingLabel="Confirming…">{copy.button}</SubmitButton>
      </form>
    </AuthCard>
  );
}
