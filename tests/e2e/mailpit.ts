import { expect } from '@playwright/test';

/** Local Supabase routes auth emails to Mailpit; see `supabase status`. */
const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324';

type Summary = { ID: string; Subject: string };

/** Waits for the newest email to `to` with a subject containing `subject`; returns its confirm link. */
export async function getEmailLink(to: string, subject: string): Promise<string> {
  let link: string | undefined;
  await expect
    .poll(
      async () => {
        const res = await fetch(
          `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`,
        );
        const { messages } = (await res.json()) as { messages: Summary[] };
        const match = messages.find((m) => m.Subject.includes(subject));
        if (!match) return undefined;
        const message = (await (await fetch(`${MAILPIT}/api/v1/message/${match.ID}`)).json()) as {
          HTML: string;
        };
        const href = /href="([^"]*\/auth\/confirm[^"]*)"/.exec(message.HTML)?.[1];
        link = href?.replaceAll('&amp;', '&');
        return link;
      },
      { message: `email "${subject}" to ${to}`, timeout: 15_000 },
    )
    .toBeTruthy();
  return link!;
}

export function uniqueEmail(prefix = 'e2e'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@test.local`;
}
