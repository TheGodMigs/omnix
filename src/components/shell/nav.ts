import type { LucideIcon } from 'lucide-react';
import type { Route } from 'next';

export type NavItem = {
  href: Route;
  label: string;
  icon: LucideIcon;
};

export function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}
