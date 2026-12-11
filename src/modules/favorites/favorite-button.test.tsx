import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expectNoAxeViolations } from '@/test/axe';
import { FavoriteButton } from './favorite-button';

const setToolFavorite = vi.fn();
vi.mock('./actions', () => ({ setToolFavorite: (...args: unknown[]) => setToolFavorite(...args) }));

describe('FavoriteButton', () => {
  beforeEach(() => setToolFavorite.mockReset());

  it('toggles and reports pressed state', async () => {
    setToolFavorite.mockResolvedValue({ ok: true, favorite: true });
    render(<FavoriteButton slug="qr-code" name="QR code generator" initial={false} />);
    const button = screen.getByRole('button', { name: 'Favorite' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(button);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Favorited' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
    expect(setToolFavorite).toHaveBeenCalledWith({ slug: 'qr-code', favorite: true });
  });

  it('rolls back and explains a failure', async () => {
    setToolFavorite.mockResolvedValue({
      ok: false,
      error: 'You’ve reached the favorites limit on your plan.',
    });
    render(<FavoriteButton slug="qr-code" name="QR code generator" initial={false} compact />);
    fireEvent.click(screen.getByRole('button', { name: 'Add QR code generator to favorites' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('favorites limit');
    expect(
      screen.getByRole('button', { name: 'Add QR code generator to favorites' }),
    ).toHaveAttribute('aria-pressed', 'false');
  });

  it('has no accessibility violations', async () => {
    const { container } = render(
      <main>
        <FavoriteButton slug="qr-code" name="QR code generator" initial compact />
      </main>,
    );
    await expectNoAxeViolations(container);
  });
});
