import { safeNextPath } from './safe-redirect';

describe('safeNextPath', () => {
  it.each([
    ['/app', '/app'],
    ['/app/projects?tab=1#top', '/app/projects?tab=1#top'],
    ['/reset-password', '/reset-password'],
  ])('keeps same-origin path %s', (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });

  it.each([
    'https://evil.example/app',
    '//evil.example',
    '/\\evil.example',
    'javascript:alert(1)',
    'app',
    '',
    undefined,
    42,
    `/${'a'.repeat(3000)}`,
  ])('rejects %s', (input) => {
    expect(safeNextPath(input)).toBe('/app');
  });

  it('uses the provided fallback', () => {
    expect(safeNextPath('//x', '/reset-password')).toBe('/reset-password');
  });
});
