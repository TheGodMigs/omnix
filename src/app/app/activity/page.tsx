import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button, ButtonLink } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { getPlanFor } from '@/lib/entitlements';
import { getCurrentUser } from '@/lib/supabase/server';
import { ActivityList, ClearHistory, activityFilterSchema } from '@/modules/activity';
import { listActivity, usedToolSlugs } from '@/modules/activity/server';
import { getTool, type ToolDefinition } from '@/modules/tools';

export const metadata: Metadata = { title: 'Activity' };

const RANGE_OPTIONS = [
  { value: 'all', label: 'All time' },
  { value: '30d', label: 'Last 30 days' },
  { value: '7d', label: 'Last 7 days' },
];

export default async function ActivityPage({ searchParams }: PageProps<'/app/activity'>) {
  const user = await getCurrentUser();
  if (!user) redirect('/sign-in?next=/app/activity');

  const raw = await searchParams;
  const filter = activityFilterSchema.parse({
    tool: typeof raw.tool === 'string' ? raw.tool : undefined,
    range: typeof raw.range === 'string' ? raw.range : undefined,
    before: typeof raw.before === 'string' ? raw.before : undefined,
  });

  const [{ items, nextBefore }, slugs, plan] = await Promise.all([
    listActivity(filter),
    usedToolSlugs(),
    getPlanFor(user.id),
  ]);
  const usedTools = slugs.map(getTool).filter((t): t is ToolDefinition => Boolean(t));
  const filtered = Boolean(filter.tool) || filter.range !== 'all';
  const retention =
    plan.limits.historyDays === null
      ? 'Your plan keeps your full history.'
      : `Your ${plan.name} plan keeps ${plan.limits.historyDays} days of history; older activity is removed automatically.`;

  const olderHref = nextBefore
    ? `/app/activity?${new URLSearchParams({
        ...(filter.tool ? { tool: filter.tool } : {}),
        range: filter.range,
        before: String(nextBefore),
      })}`
    : null;

  return (
    <div className="container-page flex flex-col gap-8 py-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <p className="label">Activity</p>
          <h1 className="text-3xl font-semibold">Activity</h1>
          <p className="max-w-[65ch] text-sm text-fg-muted">
            What you’ve done in OMNIX. Only which tool or project you used is recorded, never your
            files or what you typed. {retention}
          </p>
        </div>
        <ClearHistory disabled={items.length === 0 && !filtered && !filter.before} />
      </header>

      <form method="get" className="flex flex-wrap items-end gap-3" aria-label="Filter activity">
        <SelectField
          label="Tool"
          name="tool"
          defaultValue={filter.tool ?? ''}
          options={[
            { value: '', label: 'All tools' },
            ...usedTools.map((t) => ({ value: t.slug, label: t.name })),
          ]}
          className="w-56"
        />
        <SelectField
          label="Period"
          name="range"
          defaultValue={filter.range}
          options={RANGE_OPTIONS}
          className="w-44"
        />
        <Button type="submit" variant="secondary">
          Apply
        </Button>
        {filtered ? (
          <Link
            href="/app/activity"
            className="h-10 content-center rounded-sm px-2 text-sm text-fg-muted hover:text-fg"
          >
            Reset
          </Link>
        ) : null}
      </form>

      {items.length > 0 ? (
        <ActivityList
          items={items.map((item) => ({ ...item, createdAt: item.createdAt.toISOString() }))}
        />
      ) : (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-line-strong p-8">
          <p className="font-medium">
            {filtered || filter.before ? 'No activity matches.' : 'No activity yet.'}
          </p>
          <p className="text-sm text-fg-muted">
            {filtered ? 'Try a different tool or period.' : 'When you use a tool, it appears here.'}
          </p>
          {filtered ? null : (
            <ButtonLink href="/app/tools" variant="secondary" size="sm">
              Open tools
            </ButtonLink>
          )}
        </div>
      )}

      {olderHref ? (
        <div>
          <ButtonLink href={olderHref as `/app/activity`} variant="secondary" size="sm">
            Show older
          </ButtonLink>
        </div>
      ) : null}
    </div>
  );
}
