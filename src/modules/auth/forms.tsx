'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { FormMessage } from '@/components/ui/form-message';
import { SubmitButton } from '@/components/ui/submit-button';
import { TextField } from '@/components/ui/text-field';
import { requestPasswordReset, signIn, signUp, updatePassword } from './actions';
import { IDLE, type FormState } from './form-state';
import { PASSWORD_MIN } from './schemas';

const errorsOf = (state: FormState) => (state.status === 'error' ? state : undefined);

export function SignUpForm() {
  const [state, action] = useActionState(signUp, IDLE);
  const err = errorsOf(state);
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      {err?.message ? <FormMessage tone="error">{err.message}</FormMessage> : null}
      <TextField
        label="Name (optional)"
        name="displayName"
        autoComplete="name"
        maxLength={80}
        defaultValue={err?.values?.displayName}
        error={err?.fieldErrors?.displayName}
      />
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={err?.values?.email}
        error={err?.fieldErrors?.email}
      />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN}
        description={`At least ${PASSWORD_MIN} characters, with letters and numbers.`}
        error={err?.fieldErrors?.password}
      />
      <SubmitButton pendingLabel="Creating account…" className="mt-2">
        Create account
      </SubmitButton>
    </form>
  );
}

export function SignInForm({ next }: { next?: string }) {
  const [state, action] = useActionState(signIn, IDLE);
  const err = errorsOf(state);
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      {err?.message ? <FormMessage tone="error">{err.message}</FormMessage> : null}
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={err?.values?.email}
        error={err?.fieldErrors?.email}
      />
      <div className="flex flex-col gap-1.5">
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          error={err?.fieldErrors?.password}
        />
        <Link
          href="/forgot-password"
          className="self-end text-xs text-fg-muted underline-offset-4 hover:text-fg hover:underline"
        >
          Forgot password?
        </Link>
      </div>
      <SubmitButton pendingLabel="Signing in…" className="mt-2">
        Sign in
      </SubmitButton>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordReset, IDLE);
  const err = errorsOf(state);
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      {err?.message ? <FormMessage tone="error">{err.message}</FormMessage> : null}
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={err?.values?.email}
        error={err?.fieldErrors?.email}
      />
      <SubmitButton pendingLabel="Sending…" className="mt-2">
        Send reset link
      </SubmitButton>
    </form>
  );
}

export function ResetPasswordForm() {
  const [state, action] = useActionState(updatePassword, IDLE);
  const err = errorsOf(state);
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      {err?.message ? <FormMessage tone="error">{err.message}</FormMessage> : null}
      <TextField
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN}
        description={`At least ${PASSWORD_MIN} characters, with letters and numbers.`}
        error={err?.fieldErrors?.password}
      />
      <TextField
        label="Confirm new password"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
        error={err?.fieldErrors?.confirm}
      />
      <SubmitButton pendingLabel="Saving…" className="mt-2">
        Save new password
      </SubmitButton>
    </form>
  );
}
