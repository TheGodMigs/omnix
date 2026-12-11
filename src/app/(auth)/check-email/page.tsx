import type { Metadata } from 'next';
import Link from 'next/link';
import { RegisterMark } from '@/components/ui/register-mark';
import { AuthCard } from '@/modules/auth';

export const metadata: Metadata = { title: 'Check your email' };

export default async function CheckEmailPage({ searchParams }: PageProps<'/check-email'>) {
  const { kind } = await searchParams;
  const reset = kind === 'reset';
  return (
    <AuthCard
      title="Check your email"
      footer={
        <Link href="/sign-in" className="text-fg underline underline-offset-4">
          Back to sign in
        </Link>
      }
    >
      <div className="flex flex-col items-start gap-3 text-sm">
        <RegisterMark className="size-6 text-accent" />
        <p>
          {reset
            ? 'If an account exists for that address, we’ve sent a link to reset its password.'
            : 'We’ve sent a confirmation link to your email address. Open it to finish creating your account.'}
        </p>
        <p className="text-fg-muted">
          The link expires in one hour. If it doesn’t arrive, check your spam folder.
        </p>
      </div>
    </AuthCard>
  );
}
