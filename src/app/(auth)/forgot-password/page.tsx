import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthCard, ForgotPasswordForm } from '@/modules/auth';

export const metadata: Metadata = { title: 'Reset password' };

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="Reset your password"
      intro="Enter your account email and we’ll send you a link to choose a new password."
      footer={
        <Link href="/sign-in" className="text-fg underline underline-offset-4">
          Back to sign in
        </Link>
      }
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}
