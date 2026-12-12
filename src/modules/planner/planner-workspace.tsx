'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { UsageMeter } from '@/components/ui/usage-meter';
import { downloadBlob } from '@/lib/download';
import { cn } from '@/lib/cn';
import { saveSection, setSectionLocked } from './actions';
import { MarkdownView } from './markdown-view';
import {
  INTAKE_FIELDS,
  INTAKE_MAX,
  SECTION_MAX,
  intakeReady,
  type Intake,
  type IntakeKey,
  type PlanSection,
} from './model';
import { PLAN_SECTIONS, type PlanSectionKey } from './sections';
import { requestSection } from './use-generate';

export type PlannerAllowance = { allowance: number; remaining: number; periodEnd: string };
export type ExportFormat = 'markdown' | 'pdf' | 'docx';

type Props = {
  projectId: string;
  intake: Intake;
  onIntakeChange: (intake: Intake) => void;
  /** True while the answers have unsaved changes: sections are written from saved answers. */
  intakeSaving: boolean;
  sections: PlanSection[];
  onSectionsChange?: (sections: PlanSection[]) => void;
  allowance: PlannerAllowance | null;
  aiAvailable: boolean;
  exports: ExportFormat[];
};

type Streaming = { key: PlanSectionKey; text: string };

const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric' });

/** The business planner: answers, AI allowance, the ten sections and exports. */
export function PlannerWorkspace(props: Props) {
  const { projectId, intake, onIntakeChange, intakeSaving, aiAvailable } = props;
  const [sections, setSections] = useState(props.sections);
  const [streaming, setStreaming] = useState<Streaming | null>(null);
  const [errors, setErrors] = useState<Partial<Record<PlanSectionKey, string>>>({});
  const [notice, setNotice] = useState('');
  const [allowance, setAllowance] = useState(props.allowance);
  const [writingAll, setWritingAll] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const stopAll = useRef(false);

  const { onSectionsChange } = props;
  useEffect(() => onSectionsChange?.(sections), [sections, onSectionsChange]);

  const update = useCallback((key: PlanSectionKey, patch: Partial<PlanSection>) => {
    setSections((list) => list.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  }, []);
  const setError = (key: PlanSectionKey, message: string | null) =>
    setErrors((e) => ({ ...e, [key]: message ?? undefined }));

  const ready = intakeReady(intake);
  const busy = streaming !== null;
  const outOfCredits = allowance !== null && allowance.remaining <= 0;
  const canGenerate = aiAvailable && ready && !intakeSaving && !outOfCredits;

  /** Writes one section; resolves true when it was saved. */
  const generate = async (key: PlanSectionKey): Promise<boolean> => {
    const title = PLAN_SECTIONS.find((s) => s.key === key)?.title ?? 'Section';
    const abort = new AbortController();
    controller.current = abort;
    setError(key, null);
    setNotice(`Writing ${title}…`);
    setStreaming({ key, text: '' });
    const outcome = await requestSection(
      { projectId, section: key },
      (text) => setStreaming((s) => (s && s.key === key ? { key, text: s.text + text } : s)),
      abort.signal,
    );
    setStreaming(null);
    controller.current = null;
    if (outcome.type === 'done') {
      update(key, {
        content: outcome.content,
        updatedAt: outcome.updatedAt,
        source: 'ai',
        locked: false,
      });
      if (outcome.remaining !== null) {
        setAllowance((a) => (a ? { ...a, remaining: outcome.remaining! } : a));
      }
      setNotice(`${title} written.`);
      return true;
    }
    if (outcome.type === 'stopped') {
      setError(
        key,
        'Stopped. The section was not changed; what was written so far still counts toward your allowance.',
      );
      setNotice(`${title} stopped.`);
      return false;
    }
    setError(key, outcome.message);
    setNotice('');
    if (outcome.code === 'allowance') setAllowance((a) => (a ? { ...a, remaining: 0 } : a));
    return false;
  };

  const writeAll = async () => {
    stopAll.current = false;
    setWritingAll(true);
    for (const def of PLAN_SECTIONS) {
      if (stopAll.current) break;
      const section = sections.find((s) => s.key === def.key);
      if (!section || section.locked || section.content.trim()) continue;
      if (!(await generate(def.key))) break;
    }
    setWritingAll(false);
  };

  const stop = () => {
    stopAll.current = true;
    controller.current?.abort();
  };

  const empty = sections.filter((s) => !s.content.trim() && !s.locked).length;

  return (
    <div className="flex flex-col gap-10">
      <IntakeForm intake={intake} onChange={onIntakeChange} />

      <section aria-labelledby="plan-sections-heading" className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="flex max-w-[65ch] flex-col gap-2">
            <h2 id="plan-sections-heading" className="text-xl font-semibold">
              Your plan
            </h2>
            <p className="text-sm text-fg-muted">
              Each section is drafted by Claude, an AI model from Anthropic, from your answers
              above. Your answers and the plan’s other sections are sent to Anthropic to do this. AI
              can be wrong: check facts and figures. This is not legal, tax or financial advice.
            </p>
          </div>
          {allowance ? (
            <div className="flex w-full max-w-72 flex-col gap-1.5">
              <UsageMeter
                label="AI allowance used"
                used={allowance.allowance - allowance.remaining}
                limit={allowance.allowance}
              />
              <p className="text-xs text-fg-muted">
                {allowance.remaining.toLocaleString('en-US')} credits left · renews{' '}
                {dateFormat.format(new Date(allowance.periodEnd))}. A section usually uses 1–2.
              </p>
            </div>
          ) : null}
        </div>

        {!aiAvailable ? (
          <p className="rounded-md border border-line px-3 py-2.5 text-sm text-fg-muted">
            AI writing isn’t available right now. You can still write and edit sections yourself.
          </p>
        ) : outOfCredits ? (
          <p className="rounded-md border border-warning/50 px-3 py-2.5 text-sm">
            You’ve used this period’s AI allowance. You can still edit sections by hand.{' '}
            <Link href="/app/billing" className="underline underline-offset-2">
              Compare plans
            </Link>
          </p>
        ) : !ready ? (
          <p className="rounded-md border border-line px-3 py-2.5 text-sm text-fg-muted">
            Describe your idea above to start writing sections.
          </p>
        ) : null}

        {aiAvailable ? (
          <div className="flex flex-wrap items-center gap-3">
            {writingAll ? (
              <Button variant="secondary" onClick={stop}>
                Stop writing
              </Button>
            ) : (
              <Button
                disabled={!canGenerate || busy || empty === 0}
                onClick={() => void writeAll()}
              >
                Write all empty sections{empty ? ` (${empty})` : ''}
              </Button>
            )}
            {intakeSaving && ready ? (
              <span className="text-sm text-fg-muted">Saving your answers…</span>
            ) : null}
          </div>
        ) : null}

        <p role="status" className="sr-only">
          {notice}
        </p>

        <ol className="flex flex-col gap-4">
          {PLAN_SECTIONS.map((def) => {
            const section = sections.find((s) => s.key === def.key)!;
            return (
              <li key={def.key}>
                <SectionCard
                  projectId={projectId}
                  title={def.title}
                  section={section}
                  streamingText={streaming?.key === def.key ? streaming.text : null}
                  error={errors[def.key] ?? null}
                  canGenerate={canGenerate && !busy}
                  aiAvailable={aiAvailable}
                  onGenerate={() => void generate(def.key)}
                  onStop={stop}
                  onSaved={(patch) => update(def.key, patch)}
                  onError={(message) => setError(def.key, message)}
                />
              </li>
            );
          })}
        </ol>
      </section>

      <ExportBar
        projectId={projectId}
        formats={props.exports}
        hasContent={sections.some((s) => s.content.trim())}
      />
    </div>
  );
}

function IntakeForm({ intake, onChange }: { intake: Intake; onChange: (next: Intake) => void }) {
  return (
    <section aria-labelledby="intake-heading" className="flex flex-col gap-5">
      <div className="flex max-w-[65ch] flex-col gap-2">
        <h2 id="intake-heading" className="text-xl font-semibold">
          About the business
        </h2>
        <p className="text-sm text-fg-muted">
          Answer in your own words; short notes are fine. Every section is written from these
          answers, and they save as you type.
        </p>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        {INTAKE_FIELDS.map((field) => (
          <IntakeField
            key={field.key}
            name={field.key}
            label={field.label}
            hint={field.hint}
            value={intake[field.key]}
            onChange={(value) => onChange({ ...intake, [field.key]: value })}
          />
        ))}
      </div>
    </section>
  );
}

function IntakeField({
  name,
  label,
  hint,
  value,
  onChange,
}: {
  name: IntakeKey;
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className={cn('flex flex-col gap-1.5', name === 'idea' && 'md:col-span-2')}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <p id={`${id}-hint`} className="text-xs text-fg-muted">
        {hint}
      </p>
      <textarea
        id={id}
        name={name}
        aria-describedby={`${id}-hint`}
        rows={name === 'idea' ? 3 : 4}
        maxLength={INTAKE_MAX}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-md border border-line-strong bg-surface px-3 py-2 text-sm text-fg placeholder:text-fg-faint hover:border-fg-faint"
      />
    </div>
  );
}

function SectionCard({
  projectId,
  title,
  section,
  streamingText,
  error,
  canGenerate,
  aiAvailable,
  onGenerate,
  onStop,
  onSaved,
  onError,
}: {
  projectId: string;
  title: string;
  section: PlanSection;
  streamingText: string | null;
  error: string | null;
  canGenerate: boolean;
  aiAvailable: boolean;
  onGenerate: () => void;
  onStop: () => void;
  onSaved: (patch: Partial<PlanSection>) => void;
  onError: (message: string | null) => void;
}) {
  const headingId = useId();
  const editorId = useId();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(section.content);
  const [saving, setSaving] = useState(false);
  const generating = streamingText !== null;
  const hasContent = section.content.trim().length > 0;

  const save = async () => {
    setSaving(true);
    onError(null);
    const result = await saveSection({
      projectId,
      key: section.key,
      content: draft,
      expectedUpdatedAt: section.updatedAt,
    });
    setSaving(false);
    if (result.ok) {
      onSaved({ content: draft, updatedAt: result.updatedAt, source: 'user' });
      setEditing(false);
    } else if (result.conflict) {
      onError(
        'This section changed in another tab or was rewritten. Reload to see the latest version before editing.',
      );
    } else {
      onError(result.error);
    }
  };

  const toggleLock = async () => {
    onError(null);
    const result = await setSectionLocked({
      projectId,
      key: section.key,
      locked: !section.locked,
    });
    if (result.ok) onSaved({ locked: !section.locked, updatedAt: result.updatedAt });
    else onError(result.conflict ? 'Reload and try again.' : result.error);
  };

  return (
    <article
      aria-labelledby={headingId}
      aria-busy={generating || undefined}
      className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-5"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 id={headingId} className="text-lg font-semibold">
            {title}
          </h3>
          {section.locked ? <Badge>Locked</Badge> : null}
          {!generating && section.source === 'ai' && hasContent ? <Badge>AI draft</Badge> : null}
          {!generating && section.source === 'user' && hasContent ? <Badge>Edited</Badge> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {generating ? (
            <Button size="sm" variant="secondary" onClick={onStop}>
              Stop
            </Button>
          ) : editing ? null : (
            <>
              {aiAvailable && !section.locked ? (
                <Button
                  size="sm"
                  variant={hasContent ? 'secondary' : 'primary'}
                  disabled={!canGenerate}
                  onClick={onGenerate}
                >
                  {hasContent ? 'Rewrite with AI' : 'Write with AI'}
                </Button>
              ) : null}
              {!section.locked ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setDraft(section.content);
                    setEditing(true);
                  }}
                >
                  {hasContent ? 'Edit' : 'Write yourself'}
                </Button>
              ) : null}
              {hasContent || section.locked ? (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-pressed={section.locked}
                  onClick={() => void toggleLock()}
                >
                  {section.locked ? 'Unlock' : 'Lock'}
                </Button>
              ) : null}
            </>
          )}
        </div>
      </header>

      {editing ? (
        <div className="flex flex-col gap-3">
          <label htmlFor={editorId} className="sr-only">
            {title} text (Markdown)
          </label>
          <textarea
            id={editorId}
            rows={12}
            maxLength={SECTION_MAX}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="rounded-md border border-line-strong bg-surface px-3 py-2 font-mono text-sm text-fg hover:border-fg-faint"
          />
          <p className="text-xs text-fg-muted">
            Markdown works: “-” for bullets, **bold**, “###” for a subheading.
          </p>
          <div className="flex gap-2">
            <Button size="sm" disabled={saving} onClick={() => void save()}>
              {saving ? 'Saving…' : 'Save section'}
            </Button>
            <Button size="sm" variant="ghost" disabled={saving} onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : generating ? (
        streamingText ? (
          <MarkdownView markdown={streamingText} />
        ) : (
          <p className="text-sm text-fg-muted">Thinking about your business…</p>
        )
      ) : hasContent ? (
        <MarkdownView markdown={section.content} />
      ) : (
        <p className="text-sm text-fg-muted">Not written yet.</p>
      )}

      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </article>
  );
}

const FORMAT_LABELS: Record<ExportFormat, string> = {
  markdown: 'Markdown',
  pdf: 'PDF',
  docx: 'Word (DOCX)',
};

function ExportBar({
  projectId,
  formats,
  hasContent,
}: {
  projectId: string;
  formats: ExportFormat[];
  hasContent: boolean;
}) {
  const [pending, setPending] = useState<ExportFormat | null>(null);
  const [error, setError] = useState('');
  const locked = (['pdf', 'docx'] as const).filter((f) => !formats.includes(f));

  const download = async (format: ExportFormat) => {
    setPending(format);
    setError('');
    try {
      const response = await fetch(`/api/planner/${projectId}/export?format=${format}`);
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
        setError(typeof body?.error === 'string' ? body.error : 'The export failed. Try again.');
        return;
      }
      const name =
        /filename="([^"]+)"/.exec(response.headers.get('content-disposition') ?? '')?.[1] ??
        `business-plan.${format === 'markdown' ? 'md' : format}`;
      downloadBlob(await response.blob(), name);
    } catch {
      setError('The export failed. Check your connection and try again.');
    } finally {
      setPending(null);
    }
  };

  return (
    <section
      aria-labelledby="export-heading"
      className="flex flex-col gap-3 border-t border-line pt-6"
    >
      <h2 id="export-heading" className="text-lg font-semibold">
        Export
      </h2>
      <div className="flex flex-wrap gap-2">
        {(['markdown', 'pdf', 'docx'] as const)
          .filter((f) => formats.includes(f))
          .map((format) => (
            <Button
              key={format}
              size="sm"
              variant="secondary"
              disabled={!hasContent || pending !== null}
              onClick={() => void download(format)}
            >
              {pending === format ? 'Preparing…' : `Download ${FORMAT_LABELS[format]}`}
            </Button>
          ))}
      </div>
      {!hasContent ? (
        <p className="text-sm text-fg-muted">Write at least one section to export the plan.</p>
      ) : null}
      {locked.length ? (
        <p className="text-sm text-fg-muted">
          PDF and Word export come with Pro.{' '}
          <Link href="/app/billing" className="text-fg underline underline-offset-2">
            Compare plans
          </Link>
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </section>
  );
}
