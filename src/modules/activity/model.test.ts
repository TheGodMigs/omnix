import { activityFilterSchema, describeActivity, groupByDay, type ActivityItem } from './model';

const row = (over: Partial<Parameters<typeof describeActivity>[0]> = {}) => ({
  id: 1,
  kind: 'tool.used',
  subject_type: 'tool',
  subject_id: 'qr-code',
  created_at: '2026-12-11T10:00:00Z',
  ...over,
});

describe('describeActivity', () => {
  it('names the tool and links to it', () => {
    expect(describeActivity(row())).toMatchObject({
      title: 'Used QR code generator',
      href: '/app/tools/qr-code',
    });
  });

  it('handles tools that no longer exist', () => {
    expect(describeActivity(row({ subject_id: 'retired-tool' }))).toMatchObject({
      href: null,
      title: expect.stringContaining('no longer available'),
    });
  });
});

describe('activityFilterSchema', () => {
  it('accepts known values', () => {
    expect(activityFilterSchema.parse({ tool: 'merge-pdf', range: '7d', before: '42' })).toEqual({
      tool: 'merge-pdf',
      range: '7d',
      before: 42,
    });
  });

  it('falls back on anything unexpected', () => {
    expect(activityFilterSchema.parse({ tool: 'nope', range: '1y', before: '-3' })).toEqual({
      tool: undefined,
      range: 'all',
      before: undefined,
    });
    expect(activityFilterSchema.parse({})).toEqual({
      tool: undefined,
      range: 'all',
      before: undefined,
    });
  });
});

describe('groupByDay', () => {
  const item = (id: number, iso: string): ActivityItem => ({
    id,
    title: 't',
    href: null,
    createdAt: new Date(iso),
  });
  const now = new Date('2026-12-11T15:00:00Z');

  it('labels today and yesterday and keeps order', () => {
    const groups = groupByDay(
      [
        item(3, '2026-12-11T09:00:00Z'),
        item(2, '2026-12-10T23:00:00Z'),
        item(1, '2026-12-01T12:00:00Z'),
      ],
      'UTC',
      now,
    );
    expect(groups.map((g) => g.label)).toEqual(['Today', 'Yesterday', 'Tue, Dec 1, 2026']);
    expect(groups.map((g) => g.items.map((i) => i.id))).toEqual([[3], [2], [1]]);
  });

  it('uses the viewer’s time zone for day boundaries', () => {
    // 02:00 UTC on the 11th is still the 10th in New York.
    const groups = groupByDay([item(1, '2026-12-11T02:00:00Z')], 'America/New_York', now);
    expect(groups[0]?.label).toBe('Yesterday');
  });
});

describe('project activity', () => {
  const base = { id: 1, subject_type: 'project', created_at: '2026-12-11T10:00:00Z' } as const;
  const id = '0b7a3c52-6f0e-4a8e-9a43-0f3e1c2d4b5a';

  it('uses the current project title and links to it', () => {
    const item = describeActivity(
      { ...base, kind: 'project.created', subject_id: id },
      new Map([[id, 'Acme April']]),
    );
    expect(item).toMatchObject({ title: 'Created Acme April', href: `/app/projects/${id}` });
    expect(
      describeActivity({ ...base, kind: 'project.edited', subject_id: id }, new Map([[id, 'Acme']]))
        .title,
    ).toBe('Edited Acme');
  });

  it('describes deleted projects without a link', () => {
    expect(describeActivity({ ...base, kind: 'project.edited', subject_id: id })).toMatchObject({
      title: 'Edited a project that has since been deleted',
      href: null,
    });
  });
});
