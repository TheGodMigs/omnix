import { render, screen } from '@testing-library/react';
import { UsageMeter } from '@/components/ui/usage-meter';
import { expectNoAxeViolations } from '@/test/axe';
import { ActivityList } from './activity-list';
import { ClearHistory } from './clear-history';

vi.mock('./actions', () => ({ clearActivity: vi.fn() }));

describe('activity UI', () => {
  it('lists activity with machine-readable times and passes axe', async () => {
    const { container } = render(
      <main>
        <ActivityList
          items={[
            {
              id: 2,
              title: 'Used Merge PDFs',
              href: '/app/tools/merge-pdf',
              createdAt: '2026-12-11T10:00:00Z',
            },
            {
              id: 1,
              title: 'Used a tool that is no longer available',
              href: null,
              createdAt: '2026-12-01T10:00:00Z',
            },
          ]}
        />
        <ClearHistory disabled={false} />
        <UsageMeter label="Favorites" used={3} limit={20} />
        <UsageMeter label="Projects" used={4} limit={null} />
      </main>,
    );
    expect(screen.getByRole('link', { name: 'Used Merge PDFs' })).toHaveAttribute(
      'href',
      '/app/tools/merge-pdf',
    );
    expect(container.querySelector('time')).toHaveAttribute('datetime', '2026-12-11T10:00:00.000Z');
    expect(screen.getByRole('meter', { name: 'Favorites' })).toHaveAttribute(
      'aria-valuetext',
      '3 of 20',
    );
    expect(screen.getByText('4 · unlimited')).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });
});
