import Link from 'next/link';
import type { Route } from 'next';
import { Menu } from 'lucide-react';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Drawer } from '@/components/ui/drawer';
import { ButtonLink } from '@/components/ui/button';
import { Wordmark } from '@/components/ui/wordmark';

const LINKS: ReadonlyArray<{ href: Route; label: string }> = [
  { href: '/tools', label: 'Tools' },
  { href: '/#first-release', label: 'First release' },
  { href: '/#platform', label: 'Platform' },
  { href: '/pricing', label: 'Pricing' },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas/85 backdrop-blur-sm">
      <div className="container-page flex h-14 items-center justify-between gap-6">
        <Link href="/" aria-label="OMNIX home" className="rounded-sm">
          <Wordmark />
        </Link>
        <nav aria-label="Main" className="hidden md:block">
          <ul className="flex items-center gap-1">
            {LINKS.map(({ href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="rounded-md px-3 py-2 text-sm text-fg-muted transition-colors duration-(--motion-fast) hover:text-fg"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-2 md:flex">
            <ThemeToggle />
            <ButtonLink href="/sign-in" variant="ghost" size="sm">
              Sign in
            </ButtonLink>
            <ButtonLink href="/sign-up" size="sm">
              Create account
            </ButtonLink>
          </div>
          <Drawer
            title="Menu"
            triggerLabel="Open menu"
            triggerClassName="grid size-10 place-items-center rounded-md text-fg-muted hover:bg-raised hover:text-fg md:hidden"
            triggerContent={<Menu aria-hidden="true" className="size-5" strokeWidth={1.5} />}
          >
            <nav aria-label="Main">
              <ul className="flex flex-col gap-1">
                {LINKS.map(({ href, label }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="flex h-11 items-center rounded-md px-3 text-base text-fg hover:bg-raised"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="mt-6 flex flex-col gap-2 border-t border-line pt-4">
              <ButtonLink href="/sign-up">Create account</ButtonLink>
              <ButtonLink href="/sign-in" variant="secondary">
                Sign in
              </ButtonLink>
            </div>
            <div className="mt-6 flex items-center justify-between border-t border-line pt-4">
              <span className="text-sm text-fg-muted">Theme</span>
              <ThemeToggle />
            </div>
          </Drawer>
        </div>
      </div>
    </header>
  );
}
