'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Drawer } from '@/components/ui/drawer';
import { Wordmark } from '@/components/ui/wordmark';
import { RegisterMark } from '@/components/ui/register-mark';
import { cn } from '@/lib/cn';
import { isActive, type NavItem } from './nav';

/**
 * Authenticated product shell: collapsible sidebar (desktop), top bar, and a drawer
 * navigation on small screens. Routes under /app adopt it from M2 onward.
 */
export function AppShell({
  nav,
  topBar,
  children,
}: {
  nav: readonly NavItem[];
  topBar?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="flex min-h-dvh">
      <aside
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface md:flex',
          'transition-[width] duration-(--motion-base) ease-(--ease-enter)',
          collapsed ? 'w-16' : 'w-62',
        )}
      >
        <div className="flex h-14 items-center border-b border-line px-4">
          <Link href="/" aria-label="OMNIX home" className="rounded-sm">
            {collapsed ? <RegisterMark className="size-5 text-accent" /> : <Wordmark />}
          </Link>
        </div>
        <nav aria-label="Primary" className="flex-1 overflow-y-auto p-2">
          <NavList nav={nav} pathname={pathname} collapsed={collapsed} />
        </nav>
        <div className="flex items-center justify-between gap-2 border-t border-line p-2">
          {collapsed ? null : <ThemeToggle />}
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            className="grid size-9 place-items-center rounded-md text-fg-muted hover:bg-raised hover:text-fg"
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" className="size-4" strokeWidth={1.5} />
            ) : (
              <PanelLeftClose aria-hidden="true" className="size-4" strokeWidth={1.5} />
            )}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-line bg-canvas/90 px-4 backdrop-blur-sm">
          <Drawer
            title="Navigation"
            triggerLabel="Open navigation"
            triggerClassName="grid size-9 place-items-center rounded-md text-fg-muted hover:bg-raised hover:text-fg md:hidden"
            triggerContent={<Menu aria-hidden="true" className="size-5" strokeWidth={1.5} />}
          >
            <nav aria-label="Primary">
              <NavList nav={nav} pathname={pathname} collapsed={false} />
            </nav>
            <div className="mt-6">
              <ThemeToggle />
            </div>
          </Drawer>
          <div className="min-w-0 flex-1">{topBar}</div>
        </header>
        <main id="main" tabIndex={-1} className="flex-1 outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}

function NavList({
  nav,
  pathname,
  collapsed,
}: {
  nav: readonly NavItem[];
  pathname: string;
  collapsed: boolean;
}) {
  return (
    <ul className="flex flex-col gap-0.5">
      {nav.map(({ href, label, icon: Icon, exact }) => {
        const active = isActive(pathname, href, exact);
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={active ? 'page' : undefined}
              title={collapsed ? label : undefined}
              className={cn(
                'flex h-9 items-center gap-3 rounded-md px-3 text-sm transition-colors duration-(--motion-fast)',
                active ? 'bg-accent-subtle text-fg' : 'text-fg-muted hover:bg-raised hover:text-fg',
                collapsed && 'justify-center px-0',
              )}
            >
              <Icon
                aria-hidden="true"
                className={cn('size-4 shrink-0', active && 'text-accent')}
                strokeWidth={1.5}
              />
              <span className={cn(collapsed && 'sr-only')}>{label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
