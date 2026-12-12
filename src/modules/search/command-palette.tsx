'use client';

import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { Route } from 'next';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useTransition,
  type KeyboardEvent,
} from 'react';
import { writePreference } from '@/components/theme/theme-store';
import { cn } from '@/lib/cn';
import {
  PROJECT_TYPES,
  createBlankBusinessPlan,
  projectHref,
  type ProjectSummary,
} from '@/modules/projects';
import { searchItems, type SearchGroup, type SearchItem } from './search';

export type PaletteEntry = SearchItem &
  (
    | { href: Route }
    | { action: 'theme-light' | 'theme-dark' | 'theme-system' | 'sign-out' | 'new-business-plan' }
  );

const GROUP_ORDER: SearchGroup[] = ['Tools', 'Projects', 'Pages', 'Actions'];

/**
 * ⌘K / Ctrl+K command palette on a native <dialog> (focus trap, Escape, inert page)
 * using the ARIA combobox + listbox pattern with aria-activedescendant.
 */
export function CommandPalette({
  entries,
  onSignOut,
  searchProjects,
}: {
  entries: PaletteEntry[];
  onSignOut: () => Promise<void>;
  /** Server search over the user's projects (Postgres full-text, owner-only). */
  searchProjects?: (query: string) => Promise<ProjectSummary[]>;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [, startTransition] = useTransition();
  const [remote, setRemote] = useState<{ query: string; entries: PaletteEntry[] }>({
    query: '',
    entries: [],
  });

  // Project search runs on the server, shortly after typing pauses; stale answers are ignored.
  useEffect(() => {
    const q = query.trim();
    if (!searchProjects || q.length < 2) return;
    let current = true;
    const timer = setTimeout(() => {
      searchProjects(q)
        .then((projects) => {
          if (!current) return;
          setRemote({
            query: q,
            entries: projects.map((project) => ({
              id: `project:${project.id}`,
              title: project.title,
              group: 'Projects',
              keywords: [],
              hint: PROJECT_TYPES[project.type].label,
              href: projectHref(project.id),
            })),
          });
        })
        .catch(() => {});
    }, 150);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, searchProjects]);

  const results = useMemo(() => {
    const found = searchItems(query, entries, 30) as PaletteEntry[];
    const projects =
      remote.query === query.trim() && query.trim().length >= 2 ? remote.entries : [];
    const all = [...found, ...projects];
    // Group in a stable order, keeping rank order within each group.
    return GROUP_ORDER.flatMap((group) => all.filter((entry) => entry.group === group));
  }, [query, entries, remote]);

  const open = () => {
    setQuery('');
    setActive(0);
    dialog.current?.showModal();
    input.current?.focus();
  };
  const close = () => dialog.current?.close();

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey) && !event.altKey) {
        event.preventDefault();
        if (dialog.current?.open) close();
        else open();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const run = (entry: PaletteEntry | undefined) => {
    if (!entry) return;
    close();
    if ('href' in entry) return router.push(entry.href);
    if (entry.action === 'sign-out') return startTransition(() => onSignOut());
    if (entry.action === 'new-business-plan') {
      // Opens the new plan; at the plan's project limit, Projects explains the options.
      return startTransition(async () => {
        const result = await createBlankBusinessPlan();
        if (!result.ok) router.push('/app/projects');
      });
    }
    writePreference(
      entry.action === 'theme-light' ? 'light' : entry.action === 'theme-dark' ? 'dark' : 'system',
    );
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const last = results.length - 1;
    if (event.key === 'ArrowDown') setActive((i) => (i >= last ? 0 : i + 1));
    else if (event.key === 'ArrowUp') setActive((i) => (i <= 0 ? last : i - 1));
    else if (event.key === 'Home') setActive(0);
    else if (event.key === 'End') setActive(Math.max(0, last));
    else if (event.key === 'Enter') run(results[active]);
    else return;
    event.preventDefault();
  };

  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [active, listId]);

  const shortcut =
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
      ? '⌘K'
      : 'Ctrl K';

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        className="flex h-9 w-full max-w-72 items-center gap-2 rounded-md border border-line-strong bg-surface px-3 text-sm text-fg-muted hover:text-fg"
      >
        <Search aria-hidden="true" strokeWidth={1.5} className="size-4" />
        <span className="flex-1 text-left">Search</span>
        <kbd suppressHydrationWarning className="hidden font-mono text-xs text-fg-muted sm:inline">
          {shortcut}
        </kbd>
      </button>
      <dialog
        ref={dialog}
        aria-label="Search OMNIX"
        className="mx-auto mt-[12vh] w-[min(36rem,calc(100vw-2rem))] rounded-lg border border-line bg-surface p-0 text-fg shadow-overlay backdrop:bg-canvas/70"
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search aria-hidden="true" strokeWidth={1.5} className="size-4 text-fg-muted" />
          <input
            ref={input}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={results.length ? `${listId}-${active}` : undefined}
            aria-label="Search tools, projects, pages and actions"
            placeholder="Search tools, projects, pages and actions…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            className="h-12 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-fg-faint"
          />
        </div>
        <ul
          id={listId}
          role="listbox"
          aria-label="Results"
          className="max-h-[50vh] overflow-y-auto p-2"
        >
          {results.map((entry, index) => {
            const startsGroup = index === 0 || results[index - 1]?.group !== entry.group;
            return (
              <li key={entry.id} role="presentation">
                {startsGroup ? (
                  <div role="presentation" className="label px-3 pt-3 pb-1">
                    {entry.group}
                  </div>
                ) : null}
                <div
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === active}
                  onMouseMove={() => setActive(index)}
                  onClick={() => run(entry)}
                  className={cn(
                    'flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-sm',
                    index === active ? 'bg-accent-subtle text-fg' : 'text-fg-muted',
                  )}
                >
                  <span>{entry.title}</span>
                  {entry.hint ? <span className="text-xs text-fg-muted">{entry.hint}</span> : null}
                </div>
              </li>
            );
          })}
        </ul>
        {results.length === 0 ? (
          <p role="status" className="px-5 pb-5 text-sm text-fg-muted">
            No results for “{query}”.
          </p>
        ) : (
          <p role="status" className="sr-only">
            {results.length} {results.length === 1 ? 'result' : 'results'}
          </p>
        )}
      </dialog>
    </>
  );
}
