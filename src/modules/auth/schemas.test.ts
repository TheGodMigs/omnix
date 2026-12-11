import {
  confirmLinkSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  toFieldErrors,
} from './schemas';

describe('signUpSchema', () => {
  it('normalises email and accepts a strong password', () => {
    const result = signUpSchema.parse({
      email: '  Ada@Example.COM ',
      password: 'correct horse 42',
    });
    expect(result.email).toBe('ada@example.com');
    expect(result.displayName).toBe('');
  });

  it.each([
    ['short1', 'Use at least 10 characters.'],
    ['onlyletterspassword', 'Include at least one number.'],
    ['1234567890', 'Include at least one letter.'],
    [`a1${'x'.repeat(80)}`, 'Use at most 72 characters.'],
  ])('rejects weak password %s', (password, message) => {
    const result = signUpSchema.safeParse({ email: 'a@b.co', password });
    expect(result.success).toBe(false);
    if (!result.success) expect(toFieldErrors(result.error).password).toBe(message);
  });

  it('rejects invalid email and long names', () => {
    const result = signUpSchema.safeParse({
      email: 'not-an-email',
      password: 'validpass123',
      displayName: 'x'.repeat(81),
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = toFieldErrors(result.error);
      expect(errors.email).toBeDefined();
      expect(errors.displayName).toBeDefined();
    }
  });
});

describe('signInSchema', () => {
  it('requires a password', () => {
    expect(signInSchema.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
  });
});

describe('resetPasswordSchema', () => {
  it('requires matching passwords', () => {
    const result = resetPasswordSchema.safeParse({
      password: 'newpass12345',
      confirm: 'other12345',
    });
    expect(result.success).toBe(false);
    if (!result.success) expect(toFieldErrors(result.error).confirm).toBe('Passwords don’t match.');
  });
});

describe('confirmLinkSchema', () => {
  it('accepts known link types only', () => {
    const base = { token_hash: 'a'.repeat(40) };
    expect(confirmLinkSchema.safeParse({ ...base, type: 'recovery' }).success).toBe(true);
    expect(confirmLinkSchema.safeParse({ ...base, type: 'magiclink' }).success).toBe(false);
    expect(confirmLinkSchema.safeParse({ token_hash: 'short', type: 'email' }).success).toBe(false);
  });
});
