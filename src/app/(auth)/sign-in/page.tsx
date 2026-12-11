import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FormMessage } from '@/components/ui/form-message';
import { safeNextPath } from '@/lib/safe-redirect';
import { getCurrentUser } from '@/lib/supabase/server';
import { AuthCard, SignInForm } from '@/modules/auth';

export const metadata: Metadata = { title: 'Sign in' };

const LINK_ERRORS: Record<string, string> = {
  'invalid-link': 'That link isn’t valid. Request a new one or sign in.',
  'expired-link': 'That link has expired or was already used. Request a new one.',
  'rate-limited': 'Too many attempts. Wait a few minutes and try again.',
};

export default async function SignInPage({ searchParams }: PageProps<'/sign-in'>) {
  const params = await searchParams;
  const next = typeof params.next === 'string' ? safeNextPath(params.next) : undefined;
  if (await getCurrentUser()) redirect((next ?? '/app') as '/app');

  const linkError = typeof params.error === 'string' ? LINK_ERRORS[params.error] : undefined;

  return (
    <AuthCard
      title="Sign in to OMNIX"
      footer={
        <>
          New to OMNIX?{' '}
          <Link href="/sign-up" className="text-fg underline underline-offset-4">
            Create an account
          </Link>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {linkError ? <FormMessage tone="error">{linkError}</FormMessage> : null}
        <SignInForm next={next} />
      </div>
    </AuthCard>
  );
}
