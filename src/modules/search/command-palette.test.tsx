import { fireEvent, render, screen } from '@testing-library/react';
import { expectNoAxeViolations } from '@/test/axe';
import { CommandPalette } from './command-palette';
import { buildPaletteEntries } from './entries';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

function setup() {
  const onSignOut = vi.fn(async () => undefined);
  render(
    <main>
      <CommandPalette entries={buildPaletteEntries()} onSignOut={onSignOut} />
    </main>,
  );
  return { onSignOut };
}

describe('CommandPalette', () => {
  beforeEach(() => push.mockReset());

  it('opens with Ctrl+K and focuses the search box', () => {
    setup();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.getByRole('combobox')).toHaveFocus();
  });

  it('navigates with arrows and Enter', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /Search/ }));
    const box = screen.getByRole('combobox');
    fireEvent.change(box, { target: { value: 'pdf' } });
    const options = screen.getAllByRole('option');
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    expect(box).toHaveAttribute('aria-activedescendant', options[0]?.id);
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    expect(box).toHaveAttribute('aria-activedescendant', options[1]?.id);
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(push).toHaveBeenCalledWith(expect.stringMatching(/^\/app\/tools\/(merge|split)-pdf$/));
  });

  it('runs actions', () => {
    const { onSignOut } = setup();
    fireEvent.click(screen.getByRole('button', { name: /Search/ }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'dark theme' } });
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
    expect(document.documentElement.dataset.theme).toBe('dark');

    fireEvent.click(screen.getByRole('button', { name: /Search/ }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'sign out' } });
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
    expect(onSignOut).toHaveBeenCalled();
  });

  it('says when nothing matches', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /Search/ }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'zzzz' } });
    expect(screen.getByText('No results for “zzzz”.')).toBeInTheDocument();
  });

  it('has no accessibility violations when open', async () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /Search/ }));
    await expectNoAxeViolations(document.body);
  });
});
