import { buildCsp, generateNonce } from './csp';

const directive = (csp: string, name: string) =>
  csp
    .split('; ')
    .find((d) => d.startsWith(`${name} `))
    ?.slice(name.length + 1)
    .split(' ') ?? [];

describe('generateNonce', () => {
  it('returns unique base64 values of 128 bits', () => {
    const a = generateNonce();
    const b = generateNonce();
    expect(a).not.toBe(b);
    expect(atob(a)).toHaveLength(16);
  });
});

describe('buildCsp (production)', () => {
  const csp = buildCsp({ nonce: 'abc123', isDev: false });

  it('allows scripts only by nonce with strict-dynamic', () => {
    expect(directive(csp, 'script-src')).toEqual(["'self'", "'nonce-abc123'", "'strict-dynamic'"]);
  });

  it('never allows unsafe-inline or unsafe-eval', () => {
    expect(csp).not.toContain('unsafe-inline');
    expect(csp).not.toContain('unsafe-eval');
  });

  it('blocks framing, plugins and foreign form targets', () => {
    expect(directive(csp, 'frame-ancestors')).toEqual(["'none'"]);
    expect(directive(csp, 'object-src')).toEqual(["'none'"]);
    expect(directive(csp, 'form-action')).toEqual(["'self'"]);
    expect(csp).toContain('upgrade-insecure-requests');
  });

  it('adds extra connect-src origins when provided', () => {
    const withSupabase = buildCsp({
      nonce: 'n',
      isDev: false,
      connectSrc: ['https://example.supabase.co'],
    });
    expect(directive(withSupabase, 'connect-src')).toEqual([
      "'self'",
      'https://example.supabase.co',
    ]);
  });
});

describe('buildCsp (development)', () => {
  it('relaxes only what React dev tooling needs', () => {
    const csp = buildCsp({ nonce: 'n', isDev: true });
    expect(directive(csp, 'script-src')).toContain("'unsafe-eval'");
    expect(directive(csp, 'style-src')).toContain("'unsafe-inline'");
    expect(csp).not.toContain('upgrade-insecure-requests');
  });
});
