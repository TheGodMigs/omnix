import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FolderKanban, LayoutDashboard } from 'lucide-react';
import type { Route } from 'next';
import { expectNoAxeViolations } from '@/test/axe';
import { AppShell } from './app-shell';
import { isActive, type NavItem } from './nav';

vi.mock('next/navigation', () => ({ usePathname: () => '/app/projects/42' }));

const nav: NavItem[] = [
  { href: '/app' as Route, label: 'Dashboard', icon: LayoutDashboard },
  { href: '/app/projects' as Route, label: 'Projects', icon: FolderKanban },
];

describe('isActive', () => {
  it('matches the route and its children only', () => {
    expect(isActive('/app/projects/42', '/app/projects')).toBe(true);
    expect(isActive('/app/projects-archive', '/app/projects')).toBe(false);
    expect(isActive('/pricing', '/')).toBe(false);
    expect(isActive('/app/tools', '/app', true)).toBe(false);
    expect(isActive('/app', '/app', true)).toBe(true);
  });
});

describe('AppShell', () => {
  it('marks the current section in the sidebar', () => {
    render(<AppShell nav={nav}>content</AppShell>);
    const sidebar = screen.getAllByRole('navigation', { name: 'Primary' })[0]!;
    expect(within(sidebar).getByRole('link', { name: 'Projects' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('collapses the sidebar while keeping labels for screen readers', async () => {
    const user = userEvent.setup();
    render(<AppShell nav={nav}>content</AppShell>);
    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.getAllByRole('link', { name: 'Dashboard' })[0]).toBeInTheDocument();
  });

  it('opens the mobile navigation drawer as a modal dialog', async () => {
    const user = userEvent.setup();
    render(<AppShell nav={nav}>content</AppShell>);
    await user.click(screen.getByRole('button', { name: 'Open navigation' }));
    const dialog = screen.getByRole('dialog', { name: 'Navigation' });
    expect(dialog).toHaveAttribute('open');
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(dialog).not.toHaveAttribute('open');
  });

  it('renders content in a focusable main landmark', () => {
    render(<AppShell nav={nav}>content</AppShell>);
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
  });

  it('has no accessibility violations', async () => {
    const { container } = render(<AppShell nav={nav}>content</AppShell>);
    await expectNoAxeViolations(container);
  });
});
