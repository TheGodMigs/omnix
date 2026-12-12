import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getPlanFor } from '@/lib/entitlements';
import { getCurrentUser } from '@/lib/supabase/server';
import { recordToolUse } from '@/modules/activity';
import { FavoriteButton } from '@/modules/favorites';
import { getFavoriteToolSlugs } from '@/modules/favorites/server';
import { createProject } from '@/modules/projects';
import { getTool, ToolPage } from '@/modules/tools';

export async function generateMetadata({
  params,
}: PageProps<'/app/tools/[slug]'>): Promise<Metadata> {
  const tool = getTool((await params).slug);
  return tool ? { title: tool.name } : {};
}

export default async function AppToolPage({ params }: PageProps<'/app/tools/[slug]'>) {
  const { slug } = await params;
  const tool = getTool(slug);
  if (!tool) notFound();
  const user = await getCurrentUser();
  if (!user) redirect(`/sign-in?next=/app/tools/${tool.slug}`);

  const [plan, favorites] = await Promise.all([getPlanFor(user.id), getFavoriteToolSlugs()]);
  return (
    <ToolPage
      tool={tool}
      backHref="/app/tools"
      batchLimit={plan.limits.batchFiles}
      onFirstUse={recordToolUse.bind(null, tool.slug)}
      saveAsProject={createProject}
      actions={
        <FavoriteButton slug={tool.slug} name={tool.name} initial={favorites.includes(tool.slug)} />
      }
    />
  );
}
