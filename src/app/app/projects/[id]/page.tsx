import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getCurrentUser } from '@/lib/supabase/server';
import { ProjectEditor, parseProjectData, projectIdSchema } from '@/modules/projects';
import { getProject } from '@/modules/projects/server';

async function load(rawId: string) {
  const id = projectIdSchema.safeParse(rawId);
  return id.success ? getProject(id.data) : null;
}

export async function generateMetadata({
  params,
}: PageProps<'/app/projects/[id]'>): Promise<Metadata> {
  const project = await load((await params).id);
  return { title: project?.title ?? 'Project' };
}

export default async function ProjectPage({ params }: PageProps<'/app/projects/[id]'>) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/sign-in?next=/app/projects/${encodeURIComponent(id)}`);

  // RLS returns nothing for someone else's project, so it is "not found" either way.
  const project = await load(id);
  if (!project) notFound();

  return (
    <div className="container-page flex flex-col gap-8 py-10">
      <Link
        href="/app/projects"
        className="inline-flex w-fit items-center gap-1.5 rounded-sm text-sm text-fg-muted hover:text-fg"
      >
        <ArrowLeft aria-hidden="true" strokeWidth={1.5} className="size-4" /> All projects
      </Link>
      <ProjectEditor
        key={project.id}
        project={{
          id: project.id,
          title: project.title,
          archived: project.archived_at !== null,
          updatedAt: project.updated_at,
          type: project.type,
          schemaVersion: project.schema_version,
          createdAt: project.created_at,
        }}
        draft={parseProjectData(project.type, project.data)}
      />
    </div>
  );
}
