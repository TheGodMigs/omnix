import { z } from 'zod';

/** Matches Supabase `password_requirements = "letters_digits"` and bcrypt's 72-byte cap. */
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 72;

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'That email address is too long.')
  .pipe(z.email('Enter a valid email address.'));

export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .max(PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters.`)
  .regex(/[A-Za-z]/, 'Include at least one letter.')
  .regex(/\d/, 'Include at least one number.');

export const signUpSchema = z.object({
  displayName: z.string().trim().max(80, 'Use at most 80 characters.').optional().default(''),
  email,
  password: newPasswordSchema,
});

export const signInSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password.').max(PASSWORD_MAX),
  next: z.string().optional(),
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z
  .object({ password: newPasswordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    message: 'Passwords don’t match.',
  });

export const EMAIL_LINK_TYPES = ['email', 'recovery', 'email_change'] as const;

export const confirmLinkSchema = z.object({
  token_hash: z.string().min(16).max(512),
  type: z.enum(EMAIL_LINK_TYPES),
  next: z.string().optional(),
});

export type FieldErrors = Partial<Record<string, string>>;

/** First message per field, for inline form errors. */
export function toFieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    out[key] ??= issue.message;
  }
  return out;
}
