import { GENERIC_AUTH_ERROR, authErrorMessage } from './errors';

describe('authErrorMessage', () => {
  it('maps known Supabase codes to friendly text', () => {
    expect(authErrorMessage('invalid_credentials')).toBe('That email and password don’t match.');
    expect(authErrorMessage('email_not_confirmed')).toMatch(/Confirm your email/);
  });

  it('falls back to a generic message without leaking details', () => {
    expect(authErrorMessage('unexpected_failure')).toBe(GENERIC_AUTH_ERROR);
    expect(authErrorMessage(undefined)).toBe(GENERIC_AUTH_ERROR);
  });
});
