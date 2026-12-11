import Link from 'next/link';
import type { Route } from 'next';
import type { ReactNode } from 'react';
import { toolsByCategory, type ToolDefinition } from './registry';

/** Grid of tools grouped by category. `hrefFor` decides public vs in-app links. */
export function ToolCatalogue({
  hrefFor,
  renderAction,
  headingLevel = 2,
}: {
  hrefFor: (tool: ToolDefinition) => Route;
  renderAction?: (tool: ToolDefinition) => ReactNode;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <div className="flex flex-col gap-10">
      {toolsByCategory().map((group) => (
        <section
          key={group.category}
          aria-labelledby={`cat-${group.category}`}
          className="flex flex-col gap-3"
        >
          <Heading id={`cat-${group.category}`} className="label">
            {group.label}
          </Heading>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {group.tools.map((tool) => (
              <ToolCard
                key={tool.slug}
                tool={tool}
                href={hrefFor(tool)}
                action={renderAction?.(tool)}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function ToolCard({
  tool,
  href,
  action,
}: {
  tool: ToolDefinition;
  href: Route;
  action?: ReactNode;
}) {
  return (
    <li className="relative flex items-start gap-3 rounded-lg border border-line bg-surface p-4 transition-colors duration-(--motion-fast) hover:border-line-strong has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-accent">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Link
          href={href}
          className="text-sm font-medium text-fg outline-none after:absolute after:inset-0 after:content-['']"
        >
          {tool.name}
        </Link>
        <p className="text-sm text-fg-muted">{tool.description}</p>
      </div>
      {action ? <div className="relative z-10">{action}</div> : null}
    </li>
  );
}
