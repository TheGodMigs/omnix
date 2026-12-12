import { isSameOrigin } from './origin';

const req = (headers: Record<string, string>) =>
  new Request('http://localhost:3000/api/ai/planner', { method: 'POST', headers });

describe('isSameOrigin', () => {
  it('accepts a request from the same host', () => {
    expect(isSameOrigin(req({ origin: 'http://localhost:3000', host: 'localhost:3000' }))).toBe(
      true,
    );
    expect(
      isSameOrigin(
        req({ origin: 'https://omnix.app', host: 'internal', 'x-forwarded-host': 'omnix.app' }),
      ),
    ).toBe(true);
  });

  it('refuses missing, foreign or malformed origins', () => {
    expect(isSameOrigin(req({ host: 'localhost:3000' }))).toBe(false);
    expect(isSameOrigin(req({ origin: 'https://evil.example', host: 'localhost:3000' }))).toBe(
      false,
    );
    expect(isSameOrigin(req({ origin: 'not a url', host: 'localhost:3000' }))).toBe(false);
    expect(
      isSameOrigin(
        req({
          origin: 'http://localhost:3000',
          host: 'localhost:3000',
          'sec-fetch-site': 'cross-site',
        }),
      ),
    ).toBe(false);
  });
});
