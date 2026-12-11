import type { Metadata } from 'next';
import { getFavoriteToolSlugs } from '@/modules/favorites/server';
import { FavoriteButton } from '@/modules/favorites';
import {
  appToolHref,
  getTool,
  ToolCard,
  ToolCatalogue,
  type ToolDefinition,
} from '@/modules/tools';

export const metadata: Metadata = { title: 'Tools' };

export default async function AppToolsPage() {
  const favoriteSlugs = await getFavoriteToolSlugs();
  const favorites = new Set(favoriteSlugs);
  const starred = favoriteSlugs.map(getTool).filter((t): t is ToolDefinition => Boolean(t));
  const star = (tool: ToolDefinition) => (
    <FavoriteButton
      key={`${tool.slug}-${favorites.has(tool.slug)}`}
      slug={tool.slug}
      name={tool.name}
      initial={favorites.has(tool.slug)}
      compact
    />
  );

  return (
    <div className="container-page flex flex-col gap-10 py-10">
      <header className="flex flex-col gap-2">
        <p className="label">Tools</p>
        <h1 className="text-3xl font-semibold">Tools</h1>
        <p className="max-w-[65ch] text-sm text-fg-muted">
          Everything runs on your device. Star a tool to keep it at the top.
        </p>
      </header>

      <section aria-labelledby="favorites-heading" className="flex flex-col gap-3">
        <h2 id="favorites-heading" className="text-lg font-semibold">
          Favorites
        </h2>
        {starred.length > 0 ? (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {starred.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} href={appToolHref(tool)} action={star(tool)} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-fg-muted">
            No favorites yet. Use the star on any tool to add it here.
          </p>
        )}
      </section>

      <section aria-labelledby="all-tools-heading" className="flex flex-col gap-6">
        <h2 id="all-tools-heading" className="text-lg font-semibold">
          All tools
        </h2>
        <ToolCatalogue hrefFor={appToolHref} renderAction={star} headingLevel={3} />
      </section>
    </div>
  );
}
