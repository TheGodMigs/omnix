import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FormMessage } from '@/components/ui/form-message';
import { UsageMeter } from '@/components/ui/usage-meter';
import { getPlanFor } from '@/lib/entitlements';
import { cn } from '@/lib/cn';
import { getCurrentUser } from '@/lib/supabase/server';
import { NewBusinessPlanButton, NewInvoiceButton, ProjectList } from '@/modules/projects';
import { countProjects, listProjects } from '@/modules/projects/server';

export const metadata: Metadata = { title: 'Projects' };

export default async function ProjectsPage({ searchParams }: PageProps<'/app/projects'>) {
  const user = await getCurrentUser();
  if (!user) redirect('/sign-in?next=/app/projects');

  const raw = await searchParams;
  const view = raw.view === 'archived' ? 'archived' : 'active';
  const [projects, total, plan] = await Promise.all([
    listProjects(view),
    countProjects(),
    getPlanFor(user.id),
  ]);
  const cap = plan.limits.projects;
  const atLimit = cap !== null && total >= cap;

  const tab = (active: boolean) =>
    cn(
      'rounded-md px-3 py-1.5 text-sm',
      active ? 'bg-accent-subtle text-fg' : 'text-fg-muted hover:text-fg',
    );

  return (
    <div className="container-page flex flex-col gap-8 py-10">
      {raw.notice === 'deleted' ? (
        <FormMessage tone="success">The project was deleted.</FormMessage>
      ) : null}
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex flex-col gap-2">
          <p className="label">Projects</p>
          <h1 className="text-3xl font-semibold">Projects</h1>
          <p className="max-w-[65ch] text-sm text-fg-muted">
            Work you’ve chosen to save, kept in your account and saved automatically as you edit.
            Business plans and the invoices you save from the invoice generator appear here.
          </p>
        </div>
        <div className="flex w-full max-w-72 flex-col gap-4">
          <UsageMeter label="Saved projects" used={total} limit={cap} />
          <div className="flex flex-wrap items-start gap-3">
            <NewBusinessPlanButton atLimit={atLimit} />
            <NewInvoiceButton atLimit={atLimit} variant="secondary" />
          </div>
        </div>
      </header>

      <nav aria-label="Project views" className="flex gap-1">
        <Link
          href="/app/projects"
          aria-current={view === 'active' ? 'page' : undefined}
          className={tab(view === 'active')}
        >
          Active
        </Link>
        <Link
          href="/app/projects?view=archived"
          aria-current={view === 'archived' ? 'page' : undefined}
          className={tab(view === 'archived')}
        >
          Archived
        </Link>
      </nav>

      {projects.length > 0 ? (
        <ProjectList projects={projects} />
      ) : view === 'archived' ? (
        <p className="text-sm text-fg-muted">No archived projects.</p>
      ) : (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-line-strong p-6">
          <p className="text-sm text-fg-muted">
            No projects yet. Start a business plan or an invoice, or save one from the invoice
            generator.
          </p>
        </div>
      )}
      {archivedNote(view, cap)}
    </div>
  );
}

function archivedNote(view: 'active' | 'archived', cap: number | null) {
  if (view !== 'archived' || cap === null) return null;
  return (
    <p className="text-xs text-fg-muted">
      Archived projects still count toward your plan’s limit of {cap}. Delete one to free a place.
    </p>
  );
}
