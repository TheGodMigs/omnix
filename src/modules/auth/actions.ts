'use server';

import type { Route } from 'next';
import { redirect } from 'next/navigation';
import { publicEnv } from '@/lib/env';
import { RULES, clientIp, rateLimit } from '@/lib/rate-limit';
import { safeNextPath } from '@/lib/safe-redirect';
import { createSupabaseServerClient, getCurrentUser } from '@/lib/supabase/server';
import { authErrorMessage } from './errors';
import type { FormState } from './form-state';
import {
  confirmLinkSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  toFieldErrors,
} from './schemas';

const tooMany = (seconds: number, values?: Record<string, string>): FormState => ({
  status: 'error',
  message: `Too many attempts. Try again in ${Math.ceil(seconds / 60)} minute${seconds > 60 ? 's' : ''}.`,
  values,
});

const field = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === 'string' ? value : undefined;
};

const confirmUrl = (next: string) =>
  `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=${encodeURIComponent(next)}`;

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse({
    displayName: field(formData, 'displayName'),
    email: field(formData, 'email'),
    password: field(formData, 'password'),
  });
  const values = {
    displayName: field(formData, 'displayName') ?? '',
    email: field(formData, 'email') ?? '',
  };
  if (!parsed.success) {
    return { status: 'error', fieldErrors: toFieldErrors(parsed.error), values };
  }

  const limited = await rateLimit([{ rule: RULES.signUpByIp, key: await clientIp() }]);
  if (!limited.ok) return tooMany(limited.retryAfterSeconds, values);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.displayName },
      emailRedirectTo: confirmUrl('/app'),
    },
  });
  if (error) return { status: 'error', message: authErrorMessage(error.code), values };

  redirect('/check-email?kind=signup');
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse({
    email: field(formData, 'email'),
    password: field(formData, 'password'),
    next: field(formData, 'next'),
  });
  const values = { email: field(formData, 'email') ?? '' };
  if (!parsed.success) {
    return { status: 'error', fieldErrors: toFieldErrors(parsed.error), values };
  }

  const limited = await rateLimit([
    { rule: RULES.signInByIp, key: await clientIp() },
    { rule: RULES.signInByEmail, key: parsed.data.email },
  ]);
  if (!limited.ok) return tooMany(limited.retryAfterSeconds, values);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) return { status: 'error', message: authErrorMessage(error.code), values };

  redirect(safeNextPath(parsed.data.next) as Route);
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: 'local' });
  redirect('/');
}

export async function requestPasswordReset(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = forgotPasswordSchema.safeParse({ email: field(formData, 'email') });
  const values = { email: field(formData, 'email') ?? '' };
  if (!parsed.success) {
    return { status: 'error', fieldErrors: toFieldErrors(parsed.error), values };
  }

  const limited = await rateLimit([
    { rule: RULES.resetByIp, key: await clientIp() },
    { rule: RULES.resetByEmail, key: parsed.data.email },
  ]);
  if (!limited.ok) return tooMany(limited.retryAfterSeconds, values);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: confirmUrl('/reset-password'),
  });
  // Same response whether or not the account exists; only surface throttling.
  if (error?.code === 'over_email_send_rate_limit' || error?.code === 'over_request_rate_limit') {
    return { status: 'error', message: authErrorMessage(error.code), values };
  }

  redirect('/check-email?kind=reset');
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect('/sign-in?next=/reset-password');

  const parsed = resetPasswordSchema.safeParse({
    password: field(formData, 'password'),
    confirm: field(formData, 'confirm'),
  });
  if (!parsed.success) return { status: 'error', fieldErrors: toFieldErrors(parsed.error) };

  const limited = await rateLimit([{ rule: RULES.passwordUpdateByUser, key: user.id }]);
  if (!limited.ok) return tooMany(limited.retryAfterSeconds);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { status: 'error', message: authErrorMessage(error.code) };

  redirect('/app?notice=password-updated');
}

/**
 * Completes an email link (sign-up confirmation, password recovery, email change).
 * Runs on a button press, not on GET, so link scanners in mail clients can't
 * consume the one-time token.
 */
export async function verifyEmailLink(formData: FormData): Promise<void> {
  const parsed = confirmLinkSchema.safeParse({
    token_hash: field(formData, 'token_hash'),
    type: field(formData, 'type'),
    next: field(formData, 'next'),
  });
  if (!parsed.success) redirect('/sign-in?error=invalid-link');

  const limited = await rateLimit([{ rule: RULES.confirmByIp, key: await clientIp() }]);
  if (!limited.ok) redirect('/sign-in?error=rate-limited');

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({
    type: parsed.data.type,
    token_hash: parsed.data.token_hash,
  });
  if (error) {
    redirect(
      error.code === 'otp_expired' ? '/sign-in?error=expired-link' : '/sign-in?error=invalid-link',
    );
  }

  const fallback = parsed.data.type === 'recovery' ? '/reset-password' : '/app';
  redirect(safeNextPath(parsed.data.next, fallback) as Route);
}
