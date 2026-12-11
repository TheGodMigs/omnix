'use client';

import { LayoutDashboard, Wrench } from 'lucide-react';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell/app-shell';
import type { NavItem } from '@/components/shell/nav';

// Only routes that exist are listed; modules add entries as they ship.
const NAV: readonly NavItem[] = [
  { href: '/app', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/app/tools', label: 'Tools', icon: Wrench },
];

export function AppFrame({ topBar, children }: { topBar: ReactNode; children: ReactNode }) {
  return (
    <AppShell nav={NAV} topBar={topBar}>
      {children}
    </AppShell>
  );
}
