import { isProtectedPath } from './auth-routes';

describe('isProtectedPath', () => {
  it('protects the app area and password reset', () => {
    expect(isProtectedPath('/app')).toBe(true);
    expect(isProtectedPath('/app/settings')).toBe(true);
    expect(isProtectedPath('/reset-password')).toBe(true);
  });

  it('leaves public pages open', () => {
    for (const path of ['/', '/pricing', '/sign-in', '/application', '/auth/confirm']) {
      expect(isProtectedPath(path)).toBe(false);
    }
  });
});
