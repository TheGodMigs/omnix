import type { LucideIcon } from 'lucide-react';
import type { Route } from 'next';

export type NavItem = {
  href: Route;
  label: string;
  icon: LucideIcon;
  /** Only active on the exact path (for a section root such as the dashboard). */
  exact?: boolean;
};

export function isActive(pathname: string, href: string, exact = false): boolean {
  if (exact || href === '/') return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}
