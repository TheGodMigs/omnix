'use client';

import { FileText } from 'lucide-react';
import Link from 'next/link';
import { useTimeZone } from '@/lib/use-time-zone';
import { PROJECT_TYPES, projectHref, type ProjectSummary } from './model';

/** Projects as cards, with the last-edited time in the viewer's time zone. */
export function ProjectList({ projects }: { projects: ProjectSummary[] }) {
  const timeZone = useTimeZone();
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {projects.map((project) => (
        <li key={project.id}>
          <Link
            href={projectHref(project.id)}
            className="flex h-full flex-col gap-3 rounded-lg border border-line bg-surface p-4 transition-colors duration-(--motion-fast) hover:border-line-strong"
          >
            <span className="flex items-center gap-2 text-xs text-fg-muted">
              <FileText aria-hidden="true" strokeWidth={1.5} className="size-4" />
              {PROJECT_TYPES[project.type].label}
              {project.archived ? ' · Archived' : ''}
            </span>
            <span className="font-medium break-words text-fg">{project.title}</span>
            <span className="mt-auto text-xs text-fg-muted">
              Edited{' '}
              <time dateTime={project.updatedAt}>{format.format(new Date(project.updatedAt))}</time>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
