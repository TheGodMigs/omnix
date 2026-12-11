import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expectNoAxeViolations } from '@/test/axe';
import { THEME_STORAGE_KEY } from './theme';
import { ThemeToggle } from './theme-toggle';

describe('ThemeToggle', () => {
  it('defaults to the system preference', () => {
    render(<ThemeToggle />);
    expect(screen.getByRole('radio', { name: 'System theme' })).toBeChecked();
  });

  it('applies and persists an explicit choice', async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);
    await user.click(screen.getByRole('radio', { name: 'Dark theme' }));
    expect(screen.getByRole('radio', { name: 'Dark theme' })).toBeChecked();
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });

  it('clears storage when returning to system', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    render(<ThemeToggle />);
    await user.click(screen.getByRole('radio', { name: 'System theme' }));
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('is keyboard operable with arrow keys', async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);
    await user.tab();
    expect(screen.getByRole('radio', { name: 'System theme' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Light theme' })).toBeChecked();
  });

  it('has no accessibility violations', async () => {
    const { container } = render(<ThemeToggle />);
    await expectNoAxeViolations(container);
  });
});
