'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { downloadBlob } from '@/lib/download';
import { useToolRuntime } from '../runtime';
import { FileDrop } from '../ui/file-drop';
import { FileList } from '../ui/file-list';
import { ToolError } from '../ui/tool-error';
import { useWorker } from '../workers/use-worker';

const MAX_FILE_BYTES = 200 * 1024 * 1024;

export default function MergePdfTool() {
  const { batchLimit, reportUse } = useToolRuntime();
  const getWorker = useWorker(
    () => new Worker(new URL('../workers/pdf.worker.ts', import.meta.url), { type: 'module' }),
  );
  const [files, setFiles] = useState<File[]>([]);
  const [name, setName] = useState('merged');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const limit = Math.max(2, batchLimit);

  const add = (incoming: File[]) => {
    setError(null);
    setDone(null);
    const pdfs = incoming.filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'),
    );
    if (pdfs.length < incoming.length)
      setError('Only PDF files can be merged; other files were skipped.');
    const tooBig = pdfs.find((f) => f.size > MAX_FILE_BYTES);
    if (tooBig) return setError('Each PDF must be under 200 MB.');
    const next = [...files, ...pdfs];
    if (next.length > limit) {
      setError(`You can merge up to ${limit} files at once on your plan.`);
      return setFiles(next.slice(0, limit));
    }
    setFiles(next);
  };

  const merge = async () => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const buffers = await Promise.all(files.map((f) => f.arrayBuffer()));
      const bytes = await getWorker().call<Uint8Array>('merge', { files: buffers }, buffers);
      const filename = `${name.trim().replace(/[\\/:*?"<>|]+/g, '-') || 'merged'}.pdf`;
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), filename);
      setDone(`Merged ${files.length} files. Your download has started.`);
      reportUse();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The PDFs couldn’t be merged.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <FileDrop
        accept="application/pdf,.pdf"
        multiple
        label="Choose PDFs or drop them here"
        hint={`Up to ${limit} files · 200 MB each`}
        onFiles={add}
        disabled={busy}
      />
      {files.length > 0 ? <FileList files={files} onChange={setFiles} reorderable /> : null}
      <ToolError message={error} />
      {done ? (
        <p role="status" className="text-sm text-success">
          {done}
        </p>
      ) : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <TextField
          label="File name"
          value={name}
          maxLength={100}
          onChange={(e) => setName(e.target.value)}
          className="sm:w-64"
        />
        <Button onClick={merge} disabled={busy || files.length < 2}>
          {busy ? 'Merging…' : 'Merge and download'}
        </Button>
      </div>
      {files.length === 1 ? (
        <p className="text-xs text-fg-muted">Add at least one more PDF.</p>
      ) : null}
    </div>
  );
}
