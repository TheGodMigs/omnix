import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { ButtonLink } from '@/components/ui/button';
import { getPlanFor } from '@/lib/entitlements';
import { getCurrentUser } from '@/lib/supabase/server';
import { getTool, ToolPage } from '@/modules/tools';

export async function generateMetadata({ params }: PageProps<'/tools/[slug]'>): Promise<Metadata> {
  const tool = getTool((await params).slug);
  if (!tool) return {};
  return {
    title: tool.name,
    description: `${tool.description} Runs in your browser — nothing is uploaded.`,
    alternates: { canonical: `/tools/${tool.slug}` },
  };
}

export default async function PublicToolPage({ params }: PageProps<'/tools/[slug]'>) {
  const tool = getTool((await params).slug);
  if (!tool) notFound();

  // Signed-in people use the workspace version (favorites and history).
  const user = await getCurrentUser();
  if (user) redirect(`/app/tools/${tool.slug}`);

  const plan = await getPlanFor(null);
  return (
    <ToolPage
      tool={tool}
      backHref="/tools"
      batchLimit={plan.limits.batchFiles}
      footer={
        <aside className="flex flex-col items-start gap-3 border-t border-line pt-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-fg-muted">
            Create a free account to favorite tools and keep a history of what you’ve used.
          </p>
          <ButtonLink href={`/sign-up`} variant="secondary" size="sm">
            Create a free account
          </ButtonLink>
        </aside>
      }
    />
  );
}
