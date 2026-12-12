import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expectNoAxeViolations } from '@/test/axe';
import { emptyInvoiceDraft } from '../engines/invoice';
import { ToolRuntimeProvider, type SaveAsProjectResult } from '../runtime';
import InvoiceGeneratorTool from './invoice-generator';

// jsdom has no Web Workers; the PDF itself is covered by the engine tests.
class FakeWorker {
  postMessage() {}
  terminate() {}
  addEventListener() {}
  removeEventListener() {}
}

beforeEach(() => vi.stubGlobal('Worker', FakeWorker));
afterEach(() => vi.unstubAllGlobals());

function asTool(
  saveAsProject?: (input: { type: 'invoice'; data: unknown }) => Promise<SaveAsProjectResult>,
) {
  return render(
    <main>
      <ToolRuntimeProvider batchLimit={1} saveAsProject={saveAsProject}>
        <InvoiceGeneratorTool />
      </ToolRuntimeProvider>
    </main>,
  );
}

describe('InvoiceGeneratorTool', () => {
  it('tells visitors nothing is saved and offers no save button', async () => {
    const { container } = asTool();
    expect(screen.queryByRole('button', { name: 'Save as project' })).toBeNull();
    expect(screen.getByText(/Sign in to save invoices as projects/)).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it('saves the current work as a project for signed-in users', async () => {
    const save = vi.fn<(input: { type: 'invoice'; data: unknown }) => Promise<SaveAsProjectResult>>(
      async () => undefined,
    );
    asTool(save);
    fireEvent.change(screen.getByLabelText('Invoice number'), { target: { value: 'INV-42' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save as project' }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0]?.[0]).toMatchObject({ type: 'invoice', data: { number: 'INV-42' } });
  });

  it('explains the plan limit with a link to plans', async () => {
    asTool(async () => ({
      error: 'You’ve used all 3 saved projects on your plan.',
      limitReached: true,
    }));
    fireEvent.click(screen.getByRole('button', { name: 'Save as project' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('You’ve used all 3 saved projects');
    expect(screen.getByRole('link', { name: 'Compare plans' })).toHaveAttribute(
      'href',
      '/app/billing',
    );
  });

  it('inside a project, starts from the saved draft and reports edits only', () => {
    const onDraftChange = vi.fn();
    const draft = { ...emptyInvoiceDraft('2026-12-01'), number: 'INV-7', notes: 'Thanks!' };
    render(<InvoiceGeneratorTool initial={draft} onDraftChange={onDraftChange} />);
    expect(screen.getByLabelText('Invoice number')).toHaveValue('INV-7');
    expect(screen.getByLabelText('Notes (optional)')).toHaveValue('Thanks!');
    expect(onDraftChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Save as project' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Invoice number'), { target: { value: 'INV-8' } });
    expect(onDraftChange).toHaveBeenLastCalledWith(expect.objectContaining({ number: 'INV-8' }));
  });
});
