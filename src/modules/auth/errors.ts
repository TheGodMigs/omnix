/**
 * Maps Supabase Auth error codes to user-facing messages. Never reveals whether an
 * account exists (sign-up and reset flows answer the same way either way).
 */
const MESSAGES: Record<string, string> = {
  invalid_credentials: 'That email and password don’t match.',
  email_not_confirmed: 'Confirm your email first. Check your inbox for the link.',
  weak_password: 'Choose a stronger password: at least 10 characters with letters and numbers.',
  same_password: 'Your new password must be different from the old one.',
  over_request_rate_limit: 'Too many attempts. Wait a few minutes and try again.',
  over_email_send_rate_limit: 'Too many emails requested. Wait a few minutes and try again.',
  otp_expired: 'This link has expired or was already used. Request a new one.',
  reauthentication_needed: 'For your security, sign in again before changing your password.',
  signup_disabled: 'New sign-ups are paused right now.',
};

export const GENERIC_AUTH_ERROR = 'Something went wrong. Try again in a moment.';

export function authErrorMessage(code: string | undefined): string {
  return (code && MESSAGES[code]) || GENERIC_AUTH_ERROR;
}
