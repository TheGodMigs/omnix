import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expectNoAxeViolations } from '@/test/axe';
import * as actions from './actions';
import { emptyBusinessPlan, toPlanSections } from './model';
import { PlannerWorkspace } from './planner-workspace';

vi.mock('./actions', () => ({ saveSection: vi.fn(), setSectionLocked: vi.fn() }));

const ID = '0b7a3c52-6f0e-4a8e-9a43-0f3e1c2d4b5a';
const intake = { ...emptyBusinessPlan().intake, idea: 'Mobile dog grooming' };
const allowance = { allowance: 50, remaining: 50, periodEnd: '2027-01-01T00:00:00Z' };

function ndjson(lines: object[]) {
  return new Response(lines.map((l) => `${JSON.stringify(l)}\n`).join(''), {
    headers: { 'content-type': 'application/x-ndjson' },
  });
}

function setup(overrides: Partial<Parameters<typeof PlannerWorkspace>[0]> = {}) {
  const onIntakeChange = vi.fn();
  const utils = render(
    <main>
      <PlannerWorkspace
        projectId={ID}
        intake={intake}
        onIntakeChange={onIntakeChange}
        intakeSaving={false}
        sections={toPlanSections([])}
        allowance={allowance}
        aiAvailable
        exports={['markdown']}
        {...overrides}
      />
    </main>,
  );
  return { ...utils, onIntakeChange };
}

const card = (name: string) => screen.getByRole('article', { name });

describe('PlannerWorkspace', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', vi.fn());
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows the answers, ten sections, the allowance and the AI disclosure, and passes axe', async () => {
    const { container, onIntakeChange } = setup();
    expect(screen.getAllByRole('article')).toHaveLength(10);
    expect(screen.getByRole('meter', { name: 'AI allowance used' })).toHaveAttribute(
      'aria-valuenow',
      '0',
    );
    expect(screen.getByText(/drafted by Claude, an AI model from Anthropic/)).toBeInTheDocument();
    expect(screen.getByText(/not legal, tax or financial advice/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: 'Pet owners' } });
    expect(onIntakeChange).toHaveBeenCalledWith({ ...intake, customer: 'Pet owners' });
    await expectNoAxeViolations(container);
  });

  it('needs the idea, saved answers and credits before writing', () => {
    const { rerender } = setup({ intake: emptyBusinessPlan().intake });
    expect(screen.getByText(/Describe your idea above/)).toBeInTheDocument();
    expect(within(card('Market')).getByRole('button', { name: 'Write with AI' })).toBeDisabled();

    rerender(
      <PlannerWorkspace
        projectId={ID}
        intake={intake}
        onIntakeChange={vi.fn()}
        intakeSaving
        sections={toPlanSections([])}
        allowance={{ ...allowance, remaining: 0 }}
        aiAvailable
        exports={['markdown']}
      />,
    );
    expect(screen.getByText(/used this period’s AI allowance/)).toBeInTheDocument();
    expect(within(card('Market')).getByRole('button', { name: 'Write with AI' })).toBeDisabled();
  });

  it('streams a section in, then shows it with the new allowance', async () => {
    vi.mocked(fetch).mockResolvedValue(
      ndjson([
        { type: 'text', text: 'Pet owners ' },
        { type: 'text', text: 'in **suburbs**.' },
        {
          type: 'done',
          content: 'Pet owners in **suburbs**.',
          updatedAt: 'v1',
          credits: 1,
          remaining: 49,
        },
      ]),
    );
    setup();
    fireEvent.click(within(card('Market')).getByRole('button', { name: 'Write with AI' }));

    await waitFor(() => expect(within(card('Market')).getByText('suburbs')).toBeInTheDocument());
    expect(within(card('Market')).getByText('AI draft')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Market written.');
    expect(screen.getByText(/49 credits left/)).toBeInTheDocument();
    const [url, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(url).toBe('/api/ai/planner');
    expect(JSON.parse(String(init?.body))).toEqual({ projectId: ID, section: 'market' });
  });

  it('shows the server’s message when writing fails', async () => {
    vi.mocked(fetch).mockResolvedValue(
      ndjson([
        { type: 'text', text: 'Partial' },
        { type: 'error', code: 'unavailable', message: 'The AI service didn’t respond.' },
      ]),
    );
    setup();
    fireEvent.click(within(card('Risks')).getByRole('button', { name: 'Write with AI' }));
    expect(await within(card('Risks')).findByRole('alert')).toHaveTextContent(
      'The AI service didn’t respond.',
    );
    expect(within(card('Risks')).getByText('Not written yet.')).toBeInTheDocument();
  });

  it('edits a section by hand and locks it', async () => {
    vi.mocked(actions.saveSection).mockResolvedValue({ ok: true, updatedAt: 'v2' });
    vi.mocked(actions.setSectionLocked).mockResolvedValue({ ok: true, updatedAt: 'v3' });
    setup();
    const market = card('Market');
    fireEvent.click(within(market).getByRole('button', { name: 'Write yourself' }));
    fireEvent.change(within(market).getByLabelText('Market text (Markdown)'), {
      target: { value: '- Suburban pet owners' },
    });
    fireEvent.click(within(market).getByRole('button', { name: 'Save section' }));
    await waitFor(() =>
      expect(within(market).getByText('Suburban pet owners')).toBeInTheDocument(),
    );
    expect(actions.saveSection).toHaveBeenCalledWith({
      projectId: ID,
      key: 'market',
      content: '- Suburban pet owners',
      expectedUpdatedAt: null,
    });

    fireEvent.click(within(market).getByRole('button', { name: 'Lock' }));
    await waitFor(() => expect(within(market).getByText('Locked')).toBeInTheDocument());
    expect(within(market).queryByRole('button', { name: /with AI/ })).not.toBeInTheDocument();
    expect(within(market).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });

  it('offers only the plan’s export formats and points to Pro for the rest', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Download Markdown' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /PDF/ })).not.toBeInTheDocument();
    expect(screen.getByText(/PDF and Word export come with Pro/)).toBeInTheDocument();
  });

  it('explains when AI writing is unavailable but keeps manual editing', () => {
    setup({ aiAvailable: false, allowance: null });
    expect(screen.getByText(/AI writing isn’t available right now/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /with AI/ })).not.toBeInTheDocument();
    expect(within(card('Market')).getByRole('button', { name: 'Write yourself' })).toBeEnabled();
  });
});
