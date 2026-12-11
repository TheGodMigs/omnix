import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/supabase/server';
import { AuthCard, SignUpForm } from '@/modules/auth';

export const metadata: Metadata = { title: 'Create account' };

export default async function SignUpPage() {
  if (await getCurrentUser()) redirect('/app');
  return (
    <AuthCard
      title="Create your OMNIX account"
      intro="Free to start. We’ll email you a link to confirm your address."
      footer={
        <>
          Already have an account?{' '}
          <Link href="/sign-in" className="text-fg underline underline-offset-4">
            Sign in
          </Link>
        </>
      }
    >
      <SignUpForm />
    </AuthCard>
  );
}
