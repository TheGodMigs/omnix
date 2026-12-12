import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/form-message';
import { Readout } from '@/components/ui/readout';
import { UsageMeter } from '@/components/ui/usage-meter';
import { aiConfigured, getAllowance } from '@/lib/ai';
import { getPlanFor } from '@/lib/entitlements';
import { createSupabaseServerClient, getCurrentUser } from '@/lib/supabase/server';
import { ActivityList } from '@/modules/activity';
import { listActivity } from '@/modules/activity/server';
import { FavoriteButton } from '@/modules/favorites';
import { getFavoriteToolSlugs } from '@/modules/favorites/server';
import { ProjectList } from '@/modules/projects';
import { countProjects, listProjects } from '@/modules/projects/server';
import { appToolHref, getTool, ToolCard, type ToolDefinition } from '@/modules/tools';

export const metadata: Metadata = { title: 'Dashboard' };

const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

export default async function DashboardPage({ searchParams }: PageProps<'/app'>) {
  const user = await getCurrentUser();
  if (!user) redirect('/sign-in?next=/app');

  const supabase = await createSupabaseServerClient();
  const [{ data: profile }, plan, favoriteSlugs, recent, recentProjects, projectCount, allowance] =
    await Promise.all([
      supabase.from('profiles').select('display_name, created_at').eq('id', user.id).single(),
      getPlanFor(user.id),
      getFavoriteToolSlugs(),
      listActivity({ range: 'all', tool: undefined, before: undefined }, 6),
      listProjects('active', 3),
      countProjects(),
      aiConfigured() ? getAllowance(supabase, user.id).catch(() => null) : Promise.resolve(null),
    ]);

  const { notice } = await searchParams;
  const name = profile?.display_name;
  const favorites = favoriteSlugs.map(getTool).filter((t): t is ToolDefinition => Boolean(t));

  return (
    <div className="container-page flex flex-col gap-10 py-10">
      {notice === 'password-updated' ? (
        <FormMessage tone="success">Your password has been updated.</FormMessage>
      ) : null}
      <header className="flex flex-col gap-2">
        <p className="label">Dashboard</p>
        <h1 className="text-3xl font-semibold">{name ? `Welcome, ${name}` : 'Welcome to OMNIX'}</h1>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <section aria-labelledby="favorites-heading" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-4">
            <h2 id="favorites-heading" className="text-lg font-semibold">
              Favorite tools
            </h2>
            <Link href="/app/tools" className="rounded-sm text-sm text-fg-muted hover:text-fg">
              All tools
            </Link>
          </div>
          {favorites.length > 0 ? (
            <ul className="grid gap-3 sm:grid-cols-2">
              {favorites.slice(0, 6).map((tool) => (
                <ToolCard
                  key={tool.slug}
                  tool={tool}
                  href={appToolHref(tool)}
                  action={<FavoriteButton slug={tool.slug} name={tool.name} initial compact />}
                />
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-line-strong p-6">
              <p className="text-sm text-fg-muted">
                Star the tools you use most and they’ll appear here.
              </p>
              <ButtonLink href="/app/tools" variant="secondary" size="sm">
                Browse tools
              </ButtonLink>
            </div>
          )}
        </section>

        <section
          aria-labelledby="plan-heading"
          className="flex flex-col gap-5 rounded-lg border border-line bg-surface p-5"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 id="plan-heading" className="text-lg font-semibold">
              Your plan
            </h2>
            <Badge tone="accent">{plan.name}</Badge>
          </div>
          <UsageMeter label="Saved projects" used={projectCount} limit={plan.limits.projects} />
          <UsageMeter label="Favorites" used={favoriteSlugs.length} limit={plan.limits.favorites} />
          {allowance ? (
            <UsageMeter
              label="AI allowance used"
              used={allowance.used}
              limit={allowance.allowance}
            />
          ) : null}
          <dl className="grid grid-cols-2 gap-4">
            <Readout
              label="History kept"
              value={
                plan.limits.historyDays === null ? 'Forever' : `${plan.limits.historyDays} days`
              }
            />
            <Readout label="Files per batch" value={plan.limits.batchFiles} />
          </dl>
          <ButtonLink href="/app/billing" variant="ghost" size="sm" className="self-start px-0">
            Plans and billing
          </ButtonLink>
        </section>
      </div>

      <section aria-labelledby="projects-heading" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <h2 id="projects-heading" className="text-lg font-semibold">
            Recent projects
          </h2>
          <Link href="/app/projects" className="rounded-sm text-sm text-fg-muted hover:text-fg">
            All projects
          </Link>
        </div>
        {recentProjects.length > 0 ? (
          <ProjectList projects={recentProjects} />
        ) : (
          <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-line-strong p-6">
            <p className="text-sm text-fg-muted">
              Save an invoice as a project and it will appear here.
            </p>
            <ButtonLink href="/app/projects" variant="secondary" size="sm">
              Go to projects
            </ButtonLink>
          </div>
        )}
      </section>

      <section aria-labelledby="activity-heading" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <h2 id="activity-heading" className="text-lg font-semibold">
            Recent activity
          </h2>
          {recent.items.length > 0 ? (
            <Link href="/app/activity" className="rounded-sm text-sm text-fg-muted hover:text-fg">
              View all
            </Link>
          ) : null}
        </div>
        {recent.items.length > 0 ? (
          <ActivityList
            headingLevel={3}
            items={recent.items.map((i) => ({ ...i, createdAt: i.createdAt.toISOString() }))}
          />
        ) : (
          <p className="text-sm text-fg-muted">
            Nothing yet. Tools you use and projects you save will show up here.
          </p>
        )}
      </section>

      <section
        aria-labelledby="account-heading"
        className="flex flex-col gap-4 border-t border-line pt-8"
      >
        <h2 id="account-heading" className="text-lg font-semibold">
          Your account
        </h2>
        <dl className="grid gap-4 sm:grid-cols-3">
          <Readout label="Email" value={user.email ?? '—'} />
          <Readout label="Email confirmed" value={user.email_confirmed_at ? 'Yes' : 'No'} />
          <Readout
            label="Member since (UTC)"
            value={profile ? dateFormat.format(new Date(profile.created_at)) : '—'}
          />
        </dl>
        <p className="max-w-[60ch] text-sm text-fg-muted">
          The AI business planner arrives in a later release.
        </p>
      </section>
    </div>
  );
}
