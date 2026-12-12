import { emptyInvoiceDraft } from '@/modules/tools';
import {
  copyTitle,
  exportProject,
  parseProjectData,
  projectRowSchema,
  type ProjectRow,
} from './model';

// Server Actions import server-only modules; these tests never call them.
vi.mock('@/modules/planner/actions', () => ({}));

const row = (patch: Partial<ProjectRow> = {}): ProjectRow => ({
  id: '0b7a3c52-6f0e-4a8e-9a43-0f3e1c2d4b5a',
  type: 'invoice',
  title: 'Invoice INV-1 · Acme',
  data: { ...emptyInvoiceDraft('2026-12-11'), number: 'INV-1' },
  schema_version: 1,
  archived_at: null,
  created_at: '2026-12-11T10:00:00Z',
  updated_at: '2026-12-11T11:00:00Z',
  ...patch,
});

describe('projects model', () => {
  it('rejects rows of unknown types', () => {
    expect(() => projectRowSchema.parse({ ...row(), type: 'spreadsheet' })).toThrow();
  });

  it('normalises stored data for its type', () => {
    const data = parseProjectData('invoice', { number: 'INV-2', currency: '???' });
    expect(data.number).toBe('INV-2');
    expect(data.currency).toBe('USD');
  });

  it('keeps copied titles within the limit', () => {
    expect(copyTitle('Q1')).toBe('Copy of Q1');
    expect(copyTitle('x'.repeat(200))).toHaveLength(200);
  });

  it('exports content without ids', () => {
    const exported = exportProject(row());
    expect(exported).toMatchObject({
      format: 'omnix.project',
      formatVersion: 1,
      type: 'invoice',
      title: 'Invoice INV-1 · Acme',
      data: { number: 'INV-1' },
    });
    expect(JSON.stringify(exported)).not.toContain('0b7a3c52');
  });
});
