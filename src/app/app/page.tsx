import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/form-message';
import { Readout } from '@/components/ui/readout';
import { createSupabaseServerClient, getCurrentUser } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Dashboard' };

const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

export default async function DashboardPage({ searchParams }: PageProps<'/app'>) {
  const user = await getCurrentUser();
  if (!user) redirect('/sign-in?next=/app');

  const supabase = await createSupabaseServerClient();
  const { data: profile } = await supabase
    .from('profiles')
    .select('display_name, created_at')
    .eq('id', user.id)
    .single();

  const { notice } = await searchParams;
  const name = profile?.display_name;

  return (
    <div className="container-page flex flex-col gap-8 py-10">
      {notice === 'password-updated' ? (
        <FormMessage tone="success">Your password has been updated.</FormMessage>
      ) : null}
      <header className="flex flex-col gap-2">
        <p className="label">Dashboard</p>
        <h1 className="text-3xl font-semibold">{name ? `Welcome, ${name}` : 'Welcome to OMNIX'}</h1>
      </header>

      <section
        aria-labelledby="account-heading"
        className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-6"
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id="account-heading" className="text-lg font-semibold">
            Your account
          </h2>
          <Badge tone="accent">Free plan</Badge>
        </div>
        <dl className="grid gap-4 sm:grid-cols-3">
          <Readout label="Email" value={user.email ?? '—'} />
          <Readout label="Email confirmed" value={user.email_confirmed_at ? 'Yes' : 'No'} />
          <Readout
            label="Member since (UTC)"
            value={profile ? dateFormat.format(new Date(profile.created_at)) : '—'}
          />
        </dl>
      </section>

      <section aria-labelledby="tools-heading" className="flex flex-col items-start gap-3">
        <h2 id="tools-heading" className="text-lg font-semibold">
          Tools
        </h2>
        <p className="max-w-[60ch] text-sm text-fg-muted">
          PDF, image, invoice, QR and developer tools that run entirely on your device. Saved
          projects and the AI business planner arrive in later releases.
        </p>
        <ButtonLink href="/app/tools" variant="secondary" size="sm">
          Open tools
        </ButtonLink>
      </section>
    </div>
  );
}
