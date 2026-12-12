'use client';

import { Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { TextareaField } from '@/components/ui/textarea-field';
import { downloadBlob } from '@/lib/download';
import {
  INVOICE_CURRENCIES,
  computeTotals,
  emptyInvoiceDraft,
  formatMoney,
  invoiceSchema,
  type InvoiceDraft,
} from '../engines/invoice';
import { useToolRuntime } from '../runtime';
import { ToolError } from '../ui/tool-error';
import { useWorker } from '../workers/use-worker';

type Item = InvoiceDraft['items'][number];

const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time
const emptyItem = (): Item => ({ description: '', quantity: '1', unitPrice: '' });

/**
 * Invoice generator. As a tool it starts empty and can be saved as a project; inside a
 * project it starts from the saved draft and reports every change for autosave.
 */
export default function InvoiceGeneratorTool({
  initial,
  onDraftChange,
}: {
  initial?: InvoiceDraft;
  onDraftChange?: (draft: InvoiceDraft) => void;
}) {
  const { reportUse, saveAsProject } = useToolRuntime();
  const inProject = Boolean(onDraftChange);
  const getWorker = useWorker(
    () => new Worker(new URL('../workers/invoice.worker.ts', import.meta.url), { type: 'module' }),
  );
  const [form, setForm] = useState<Omit<InvoiceDraft, 'items'>>(() => {
    const { items: _items, ...rest } = initial ?? emptyInvoiceDraft(today());
    void _items;
    return rest;
  });
  const [items, setItems] = useState<Item[]>(() =>
    initial?.items.length ? initial.items : [emptyItem()],
  );
  const [saveError, setSaveError] = useState<{ message: string; limitReached: boolean } | null>(
    null,
  );
  const [saving, startSaving] = useTransition();

  // Report real edits to the project autosave (never the content it started with).
  const reported = useRef<string | null>(null);
  useEffect(() => {
    const draft = { ...form, items };
    const json = JSON.stringify(draft);
    if (reported.current === null) {
      reported.current = json;
      return;
    }
    if (json === reported.current) return;
    reported.current = json;
    onDraftChange?.(draft);
  }, [form, items, onDraftChange]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const setItem = (index: number, patch: Partial<Item>) =>
    setItems((list) => list.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  // Live totals from whichever rows are currently valid.
  const preview = useMemo(() => {
    const parsed = invoiceSchema.shape.items.element
      .array()
      .safeParse(items.filter((i) => i.unitPrice.trim()));
    const tax = invoiceSchema.shape.taxRate.safeParse(form.taxRate);
    if (!parsed.success || !tax.success) return null;
    return computeTotals({ items: parsed.data, taxRate: tax.data });
  }, [items, form.taxRate]);

  const download = async () => {
    setError(null);
    const result = invoiceSchema.safeParse({ ...form, items });
    if (!result.success) {
      const next: Record<string, string> = {};
      for (const issue of result.error.issues) next[issue.path.join('.')] ??= issue.message;
      setErrors(next);
      setError('Check the highlighted fields.');
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const bytes = await getWorker().call<Uint8Array>('render', { ...form, items });
      const safe = result.data.number.replace(/[^\w.-]+/g, '-');
      downloadBlob(
        new Blob([bytes as BlobPart], { type: 'application/pdf' }),
        `invoice-${safe}.pdf`,
      );
      reportUse();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The invoice couldn’t be created.');
    } finally {
      setBusy(false);
    }
  };

  const saveProject = () => {
    if (!saveAsProject) return;
    setSaveError(null);
    startSaving(async () => {
      const result = await saveAsProject({ type: 'invoice', data: { ...form, items } });
      if (result)
        setSaveError({ message: result.error, limitReached: Boolean(result.limitReached) });
    });
  };

  const currency = form.currency;

  return (
    <div className="flex flex-col gap-8">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <TextField
          label="Invoice number"
          value={form.number}
          maxLength={40}
          onChange={(e) => set('number', e.target.value)}
          error={errors.number}
        />
        <TextField
          label="Issue date"
          type="date"
          value={form.issueDate}
          onChange={(e) => set('issueDate', e.target.value)}
          error={errors.issueDate}
        />
        <TextField
          label="Due date (optional)"
          type="date"
          value={form.dueDate}
          onChange={(e) => set('dueDate', e.target.value)}
          error={errors.dueDate}
        />
        <SelectField
          label="Currency"
          value={currency}
          onChange={(e) => set('currency', e.target.value as typeof currency)}
          options={INVOICE_CURRENCIES.map((c) => ({ value: c, label: c }))}
        />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {(['from', 'to'] as const).map((key) => (
          <fieldset key={key} className="flex flex-col gap-3">
            <legend className="label mb-2">{key === 'from' ? 'From' : 'Bill to'}</legend>
            <TextField
              label="Name or business"
              value={form[key].name}
              maxLength={120}
              onChange={(e) => set(key, { ...form[key], name: e.target.value })}
              error={errors[`${key}.name`]}
            />
            <TextareaField
              label="Address and contact details"
              value={form[key].details}
              maxLength={500}
              onChange={(e) => set(key, { ...form[key], details: e.target.value })}
              className="[&_textarea]:min-h-24 [&_textarea]:font-sans"
            />
          </fieldset>
        ))}
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="label mb-2">Items</legend>
        {errors.items ? <p className="text-xs text-danger">{errors.items}</p> : null}
        {items.map((item, index) => (
          <div
            key={index}
            className="grid items-start gap-3 rounded-lg border border-line bg-surface p-3 sm:grid-cols-[1fr_6rem_8rem_auto]"
          >
            <TextField
              label={`Item ${index + 1} description`}
              value={item.description}
              maxLength={200}
              onChange={(e) => setItem(index, { description: e.target.value })}
              error={errors[`items.${index}.description`]}
            />
            <TextField
              label="Qty"
              inputMode="decimal"
              value={item.quantity}
              onChange={(e) => setItem(index, { quantity: e.target.value })}
              error={errors[`items.${index}.quantity`]}
            />
            <TextField
              label={`Price (${currency})`}
              inputMode="decimal"
              placeholder="0.00"
              value={item.unitPrice}
              onChange={(e) => setItem(index, { unitPrice: e.target.value })}
              error={errors[`items.${index}.unitPrice`]}
            />
            <Button
              variant="ghost"
              size="sm"
              className="sm:mt-7"
              aria-label={`Remove item ${index + 1}`}
              disabled={items.length === 1}
              onClick={() => setItems((list) => list.filter((_, i) => i !== index))}
            >
              <Trash2 aria-hidden="true" strokeWidth={1.5} className="size-4" />
            </Button>
          </div>
        ))}
        <div>
          <Button
            variant="secondary"
            size="sm"
            disabled={items.length >= 100}
            onClick={() => setItems((list) => [...list, emptyItem()])}
          >
            <Plus aria-hidden="true" strokeWidth={1.5} className="size-4" /> Add item
          </Button>
        </div>
      </fieldset>

      <div className="grid gap-6 md:grid-cols-[1fr_18rem]">
        <TextareaField
          label="Notes (optional)"
          value={form.notes}
          maxLength={1000}
          placeholder="Payment terms, bank details, thank-you note…"
          onChange={(e) => set('notes', e.target.value)}
          className="[&_textarea]:min-h-24 [&_textarea]:font-sans"
        />
        <div className="flex flex-col gap-3">
          <TextField
            label="Tax rate (%)"
            inputMode="decimal"
            value={form.taxRate}
            onChange={(e) => set('taxRate', e.target.value)}
            error={errors.taxRate}
          />
          <dl
            className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-4 font-mono text-sm tabular-nums"
            aria-live="polite"
          >
            <div className="flex justify-between">
              <dt className="text-fg-muted">Subtotal</dt>
              <dd>{preview ? formatMoney(preview.subtotal, currency) : '—'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-fg-muted">Tax</dt>
              <dd>{preview ? formatMoney(preview.tax, currency) : '—'}</dd>
            </div>
            <div className="mt-1 flex justify-between border-t border-line pt-2 font-semibold">
              <dt>Total</dt>
              <dd>{preview ? formatMoney(preview.total, currency) : '—'}</dd>
            </div>
          </dl>
        </div>
      </div>

      <ToolError message={error} />
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <Button onClick={download} disabled={busy}>
            {busy ? 'Creating PDF…' : 'Download PDF'}
          </Button>
          {saveAsProject && !inProject ? (
            <Button variant="secondary" onClick={saveProject} disabled={saving}>
              {saving ? 'Saving…' : 'Save as project'}
            </Button>
          ) : null}
        </div>
        {saveError ? (
          <p role="alert" className="text-sm text-danger">
            {saveError.message}{' '}
            {saveError.limitReached ? (
              <Link href="/app/billing" className="underline underline-offset-2">
                Compare plans
              </Link>
            ) : null}
          </p>
        ) : null}
        {inProject ? null : (
          <p className="text-xs text-fg-muted">
            {saveAsProject
              ? 'The PDF is made on your device. Nothing you type is saved unless you save it as a project.'
              : 'Nothing you type here is saved or sent anywhere. Sign in to save invoices as projects.'}
          </p>
        )}
      </div>
    </div>
  );
}
