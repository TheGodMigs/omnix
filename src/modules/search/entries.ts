import type { Route } from 'next';
import { TOOLS, TOOL_CATEGORIES, appToolHref } from '@/modules/tools';
import type { PaletteEntry } from './command-palette';

/** Everything the palette can find. Only routes and actions that exist are listed. */
export function buildPaletteEntries(): PaletteEntry[] {
  return [
    ...TOOLS.map((tool) => ({
      id: `tool:${tool.slug}`,
      title: tool.name,
      group: 'Tools' as const,
      keywords: [...tool.keywords, TOOL_CATEGORIES[tool.category]],
      hint: TOOL_CATEGORIES[tool.category],
      href: appToolHref(tool),
    })),
    {
      id: 'page:dashboard',
      title: 'Dashboard',
      group: 'Pages',
      keywords: ['home', 'overview'],
      href: '/app',
    },
    {
      id: 'page:tools',
      title: 'All tools',
      group: 'Pages',
      keywords: ['catalogue', 'utilities'],
      href: '/app/tools',
    },
    {
      id: 'page:projects',
      title: 'Projects',
      group: 'Pages',
      keywords: ['saved', 'invoices', 'business plans', 'documents', 'work'],
      href: '/app/projects',
    },
    {
      id: 'action:new-business-plan',
      title: 'New business plan',
      group: 'Actions',
      keywords: ['create', 'plan', 'business', 'ai', 'planner', 'startup'],
      action: 'new-business-plan',
    },
    {
      id: 'action:new-invoice',
      title: 'New invoice',
      group: 'Actions',
      keywords: ['create', 'bill', 'invoice'],
      href: '/app/tools/invoice-generator' as Route,
    },
    {
      id: 'page:activity',
      title: 'Activity history',
      group: 'Pages',
      keywords: ['history', 'recent', 'log'],
      href: '/app/activity',
    },
    {
      id: 'page:billing',
      title: 'Plans and billing',
      group: 'Pages',
      keywords: ['upgrade', 'plus', 'pro', 'pricing', 'subscription', 'invoice', 'card'],
      href: '/app/billing',
    },
    {
      id: 'action:light',
      title: 'Use light theme',
      group: 'Actions',
      keywords: ['theme', 'appearance', 'day'],
      action: 'theme-light',
    },
    {
      id: 'action:dark',
      title: 'Use dark theme',
      group: 'Actions',
      keywords: ['theme', 'appearance', 'night'],
      action: 'theme-dark',
    },
    {
      id: 'action:system',
      title: 'Use system theme',
      group: 'Actions',
      keywords: ['theme', 'appearance', 'auto'],
      action: 'theme-system',
    },
    {
      id: 'action:sign-out',
      title: 'Sign out',
      group: 'Actions',
      keywords: ['log out', 'logout', 'exit'],
      action: 'sign-out',
    },
  ];
}
