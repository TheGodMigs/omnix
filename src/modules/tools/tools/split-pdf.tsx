'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { downloadBlob, formatBytes } from '@/lib/download';
import { useToolRuntime } from '../runtime';
import { FileDrop } from '../ui/file-drop';
import { ToolError } from '../ui/tool-error';
import { useWorker } from '../workers/use-worker';

const MAX_FILE_BYTES = 200 * 1024 * 1024;

export default function SplitPdfTool() {
  const { reportUse } = useToolRuntime();
  const getWorker = useWorker(
    () => new Worker(new URL('../workers/pdf.worker.ts', import.meta.url), { type: 'module' }),
  );
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<number | null>(null);
  const [mode, setMode] = useState<'ranges' | 'every'>('ranges');
  const [ranges, setRanges] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const choose = async ([picked]: File[]) => {
    setError(null);
    setDone(null);
    setPages(null);
    if (!picked) return;
    if (!(picked.type === 'application/pdf' || picked.name.toLowerCase().endsWith('.pdf'))) {
      return setError('Choose a PDF file.');
    }
    if (picked.size > MAX_FILE_BYTES) return setError('The PDF must be under 200 MB.');
    setFile(picked);
    try {
      setPages(await getWorker().call<number>('count', { file: await picked.arrayBuffer() }));
    } catch (e) {
      setFile(null);
      setError(e instanceof Error ? e.message : 'This PDF couldn’t be read.');
    }
  };

  const base = (file?.name ?? 'document').replace(/\.pdf$/i, '');

  const run = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const buffer = await file.arrayBuffer();
      if (mode === 'every') {
        const zip = await getWorker().call<Uint8Array>(
          'splitAll',
          { file: buffer, baseName: base },
          [buffer],
        );
        downloadBlob(new Blob([zip as BlobPart], { type: 'application/zip' }), `${base}-pages.zip`);
        setDone(`Split into ${pages} files, downloaded as a ZIP.`);
      } else {
        const bytes = await getWorker().call<Uint8Array>('extract', { file: buffer, ranges }, [
          buffer,
        ]);
        downloadBlob(
          new Blob([bytes as BlobPart], { type: 'application/pdf' }),
          `${base}-extract.pdf`,
        );
        setDone('Your new PDF has downloaded.');
      }
      reportUse();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The PDF couldn’t be split.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <FileDrop
        accept="application/pdf,.pdf"
        label="Choose a PDF or drop it here"
        hint="One file · up to 200 MB"
        onFiles={choose}
        disabled={busy}
      />
      {file ? (
        <p className="font-mono text-sm text-fg-muted">
          <span className="text-fg">{file.name}</span> · {formatBytes(file.size)}
          {pages !== null ? ` · ${pages} ${pages === 1 ? 'page' : 'pages'}` : ' · reading…'}
        </p>
      ) : null}
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-medium">What do you want?</legend>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name="split-mode"
            checked={mode === 'ranges'}
            onChange={() => setMode('ranges')}
            className="accent-(--accent)"
          />
          Extract or reorder pages into one PDF
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name="split-mode"
            checked={mode === 'every'}
            onChange={() => setMode('every')}
            className="accent-(--accent)"
          />
          Every page as a separate PDF (ZIP)
        </label>
      </fieldset>
      {mode === 'ranges' ? (
        <TextField
          label="Pages"
          placeholder="1-3, 5, 8-"
          value={ranges}
          onChange={(e) => setRanges(e.target.value)}
          description="Pages and ranges, in the order you want them. “8-” means page 8 to the end; “3, 1, 2” reorders."
          className="sm:w-96"
        />
      ) : null}
      <ToolError message={error} />
      {done ? (
        <p role="status" className="text-sm text-success">
          {done}
        </p>
      ) : null}
      <div>
        <Button
          onClick={run}
          disabled={busy || !file || pages === null || (mode === 'ranges' && !ranges.trim())}
        >
          {busy ? 'Working…' : mode === 'every' ? 'Split and download' : 'Extract and download'}
        </Button>
      </div>
    </div>
  );
}
