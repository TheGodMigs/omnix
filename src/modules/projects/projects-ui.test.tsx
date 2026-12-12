import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expectNoAxeViolations } from '@/test/axe';
import * as actions from './actions';
import { NewInvoiceButton } from './new-invoice-button';
import { ProjectActions } from './project-actions';
import { ProjectList } from './project-list';

// Server Actions import server-only modules; these tests never call them.
vi.mock('@/modules/planner/actions', () => ({}));

vi.mock('./actions', () => ({
  createBlankInvoice: vi.fn(),
  deleteProject: vi.fn(),
  duplicateProject: vi.fn(),
  renameProject: vi.fn(),
  setProjectArchived: vi.fn(),
}));
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

const ID = '0b7a3c52-6f0e-4a8e-9a43-0f3e1c2d4b5a';
const project = {
  id: ID,
  title: 'Invoice INV-1 · Acme',
  archived: false,
  updatedAt: '2026-12-11T11:00:00Z',
  type: 'invoice' as const,
  schemaVersion: 1,
  createdAt: '2026-12-11T10:00:00Z',
};
const getExport = vi.fn(() => ({ format: 'omnix.project' }));

describe('projects UI', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists projects as links with their edit time, and passes axe', async () => {
    const { container } = render(
      <main>
        <ProjectList
          projects={[
            {
              id: ID,
              type: 'invoice',
              title: 'Acme March',
              archived: false,
              updatedAt: '2026-12-11T10:00:00Z',
            },
          ]}
        />
        <NewInvoiceButton atLimit={false} />
      </main>,
    );
    expect(screen.getByRole('link', { name: /Acme March/ })).toHaveAttribute(
      'href',
      `/app/projects/${ID}`,
    );
    expect(container.querySelector('time')).toHaveAttribute('datetime', '2026-12-11T10:00:00Z');
    await expectNoAxeViolations(container);
  });

  it('at the plan limit, disables New invoice and links to plans', () => {
    render(<NewInvoiceButton atLimit />);
    expect(screen.getByRole('button', { name: 'New invoice' })).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Compare plans' })).toHaveAttribute(
      'href',
      '/app/billing',
    );
  });

  it('renames through a dialog and keeps autosave in step with the new version', async () => {
    vi.mocked(actions.renameProject).mockResolvedValue({ ok: true, updatedAt: 'v2' });
    const onVersion = vi.fn();
    const { container } = render(
      <main>
        <ProjectActions project={project} onVersion={onVersion} getExport={getExport} />
      </main>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    const field = screen.getByLabelText('Project name');
    expect(field).toHaveValue('Invoice INV-1 · Acme');
    fireEvent.change(field, { target: { value: 'Acme April' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Acme April'),
    );
    expect(actions.renameProject).toHaveBeenCalledWith({ id: ID, title: 'Acme April' });
    expect(onVersion).toHaveBeenCalledWith('v2');
    await expectNoAxeViolations(container);
  });

  it('shows a rename error in the dialog', async () => {
    vi.mocked(actions.renameProject).mockResolvedValue({
      ok: false,
      error: 'Give the project a name.',
    });
    render(<ProjectActions project={project} onVersion={vi.fn()} getExport={getExport} />);
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    fireEvent.change(screen.getByLabelText('Project name'), { target: { value: ' ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Give the project a name.')).toBeInTheDocument();
  });

  it('archives and restores', async () => {
    vi.mocked(actions.setProjectArchived).mockResolvedValue({ ok: true, updatedAt: 'v3' });
    render(<ProjectActions project={project} onVersion={vi.fn()} getExport={getExport} />);
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    expect(await screen.findByRole('button', { name: 'Restore' })).toBeInTheDocument();
    expect(actions.setProjectArchived).toHaveBeenCalledWith({ id: ID, archived: true });
  });

  it('asks before deleting', async () => {
    vi.mocked(actions.deleteProject).mockResolvedValue({
      ok: false,
      error: 'That project no longer exists.',
    });
    render(<ProjectActions project={project} onVersion={vi.fn()} getExport={getExport} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('dialog', { name: 'Delete this project?' })).toBeInTheDocument();
    expect(actions.deleteProject).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete project' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That project no longer exists.');
    expect(actions.deleteProject).toHaveBeenCalledWith(ID);
  });

  it('explains the limit when a copy does not fit', async () => {
    vi.mocked(actions.duplicateProject).mockResolvedValue({
      ok: false,
      error: 'You’ve used all 3 saved projects on your plan.',
      limitReached: true,
    });
    render(<ProjectActions project={project} onVersion={vi.fn()} getExport={getExport} />);
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('You’ve used all 3 saved projects');
    expect(screen.getByRole('link', { name: 'Compare plans' })).toHaveAttribute(
      'href',
      '/app/billing',
    );
  });
});
