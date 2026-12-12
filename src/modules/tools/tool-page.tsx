import Link from 'next/link';
import type { Route } from 'next';
import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { TOOL_CATEGORIES, type ToolDefinition, type ToolSlug } from './registry';
import { ToolRuntimeProvider, type SaveAsProjectResult } from './runtime';
import { ToolComponent } from './tool-component';
import { PrivacyBadge } from './ui/privacy-badge';

export function ToolPage({
  tool,
  backHref,
  batchLimit,
  onFirstUse,
  saveAsProject,
  actions,
  footer,
}: {
  tool: ToolDefinition;
  backHref: Route;
  batchLimit: number;
  onFirstUse?: () => Promise<unknown>;
  saveAsProject?: (input: { type: 'invoice'; data: unknown }) => Promise<SaveAsProjectResult>;
  actions?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="container-page flex flex-col gap-8 py-10">
      <Link
        href={backHref}
        className="inline-flex w-fit items-center gap-1.5 rounded-sm text-sm text-fg-muted hover:text-fg"
      >
        <ArrowLeft aria-hidden="true" strokeWidth={1.5} className="size-4" /> All tools
      </Link>
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-2">
            <p className="label">{TOOL_CATEGORIES[tool.category]}</p>
            <h1 className="text-3xl font-semibold">{tool.name}</h1>
          </div>
          {actions}
        </div>
        <p className="max-w-[65ch] text-fg-muted">{tool.description}</p>
        <PrivacyBadge handlesFiles={tool.handlesFiles} />
      </header>
      <ToolRuntimeProvider
        batchLimit={batchLimit}
        onFirstUse={onFirstUse}
        saveAsProject={saveAsProject}
      >
        <ToolComponent slug={tool.slug as ToolSlug} />
      </ToolRuntimeProvider>
      {footer}
    </div>
  );
}
