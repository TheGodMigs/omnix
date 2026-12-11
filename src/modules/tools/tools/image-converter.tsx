'use client';

import { zipSync } from 'fflate';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { downloadBlob, formatBytes, withExtension } from '@/lib/download';
import {
  ACCEPTED_IMAGE_TYPES,
  IMAGE_FORMATS,
  MAX_IMAGE_BYTES,
  type ConvertResult,
  type ImageFormat,
} from '../engines/image';
import { useToolRuntime } from '../runtime';
import { FileDrop } from '../ui/file-drop';
import { FileList } from '../ui/file-list';
import { ToolError } from '../ui/tool-error';
import { useWorker } from '../workers/use-worker';

type Output = { name: string; blob: Blob; width: number; height: number; before: number };

/** Browsers silently fall back to PNG for formats they can't encode. */
function canEncode(mime: string): Promise<boolean> {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    canvas.toBlob((blob) => resolve(blob?.type === mime), mime);
  });
}

const dimension = (value: string) => {
  const n = Number(value);
  return value.trim() && Number.isInteger(n) && n > 0 && n <= 16384 ? n : null;
};

export default function ImageConverterTool() {
  const { batchLimit, reportUse } = useToolRuntime();
  const getWorker = useWorker(
    () => new Worker(new URL('../workers/image.worker.ts', import.meta.url), { type: 'module' }),
  );
  const [files, setFiles] = useState<File[]>([]);
  const [format, setFormat] = useState<ImageFormat>('webp');
  const [quality, setQuality] = useState(80);
  const [maxWidth, setMaxWidth] = useState('');
  const [maxHeight, setMaxHeight] = useState('');
  const [supported, setSupported] = useState<ImageFormat[]>(['jpeg', 'png']);
  const [outputs, setOutputs] = useState<Output[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all(
      (Object.keys(IMAGE_FORMATS) as ImageFormat[]).map(async (f) =>
        (await canEncode(IMAGE_FORMATS[f].mime)) ? f : null,
      ),
    ).then((list) => {
      if (cancelled) return;
      const ok = list.filter((f): f is ImageFormat => f !== null);
      setSupported(ok);
      setFormat((current) => (ok.includes(current) ? current : 'jpeg'));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const widthError =
    maxWidth && dimension(maxWidth) === null ? 'Use a whole number from 1 to 16384.' : undefined;
  const heightError =
    maxHeight && dimension(maxHeight) === null ? 'Use a whole number from 1 to 16384.' : undefined;

  const add = (incoming: File[]) => {
    setError(null);
    setOutputs([]);
    const images = incoming.filter((f) => ACCEPTED_IMAGE_TYPES.includes(f.type));
    if (images.length < incoming.length)
      setError('Some files weren’t supported images and were skipped.');
    if (images.some((f) => f.size > MAX_IMAGE_BYTES))
      return setError('Each image must be under 50 MB.');
    const next = [...files, ...images];
    if (next.length > batchLimit) {
      setError(
        batchLimit === 1
          ? 'Your plan converts one image at a time. Remove the current image to choose another.'
          : `Your plan converts up to ${batchLimit} images at once.`,
      );
    }
    setFiles(next.slice(0, batchLimit));
  };

  const convert = async () => {
    setBusy(true);
    setError(null);
    setOutputs([]);
    const results: Output[] = [];
    try {
      for (const file of files) {
        const bytes = await file.arrayBuffer();
        const result = await getWorker().call<ConvertResult>(
          'convert',
          {
            bytes,
            type: file.type,
            format,
            quality: quality / 100,
            maxWidth: dimension(maxWidth),
            maxHeight: dimension(maxHeight),
          },
          [bytes],
        );
        results.push({
          name: withExtension(file.name, IMAGE_FORMATS[format].extension),
          blob: new Blob([result.bytes], { type: IMAGE_FORMATS[format].mime }),
          width: result.width,
          height: result.height,
          before: file.size,
        });
      }
      setOutputs(results);
      reportUse();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The image couldn’t be converted.');
    } finally {
      setBusy(false);
    }
  };

  const downloadAll = async () => {
    const entries: Record<string, Uint8Array> = {};
    for (const output of outputs) {
      let name = output.name;
      for (let n = 2; entries[name]; n += 1) name = output.name.replace(/(\.[^.]+)$/, `-${n}$1`);
      entries[name] = new Uint8Array(await output.blob.arrayBuffer());
    }
    downloadBlob(
      new Blob([zipSync(entries, { level: 0 }) as BlobPart], { type: 'application/zip' }),
      'images.zip',
    );
  };

  const lossy = IMAGE_FORMATS[format].lossy;

  return (
    <div className="flex flex-col gap-5">
      <FileDrop
        accept={ACCEPTED_IMAGE_TYPES.join(',')}
        multiple={batchLimit > 1}
        label={
          batchLimit > 1 ? 'Choose images or drop them here' : 'Choose an image or drop it here'
        }
        hint={`JPEG, PNG, WebP, GIF, AVIF or BMP · up to 50 MB${batchLimit > 1 ? ` · ${batchLimit} at once` : ''}`}
        onFiles={add}
        disabled={busy}
      />
      {files.length > 0 ? (
        <FileList
          files={files}
          onChange={(f) => {
            setFiles(f);
            setOutputs([]);
          }}
        />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SelectField
          label="Convert to"
          value={format}
          onChange={(e) => setFormat(e.target.value as ImageFormat)}
          options={supported.map((f) => ({ value: f, label: IMAGE_FORMATS[f].label }))}
        />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="image-quality" className="text-sm font-medium">
            Quality{' '}
            <span className="font-mono text-fg-muted tabular-nums">
              {lossy ? `${quality}%` : 'lossless'}
            </span>
          </label>
          <input
            id="image-quality"
            type="range"
            min={10}
            max={100}
            step={5}
            value={quality}
            disabled={!lossy}
            onChange={(e) => setQuality(Number(e.target.value))}
            className="h-10 accent-(--accent) disabled:opacity-50"
          />
        </div>
        <TextField
          label="Max width (px)"
          inputMode="numeric"
          placeholder="Original"
          value={maxWidth}
          onChange={(e) => setMaxWidth(e.target.value)}
          error={widthError}
        />
        <TextField
          label="Max height (px)"
          inputMode="numeric"
          placeholder="Original"
          value={maxHeight}
          onChange={(e) => setMaxHeight(e.target.value)}
          error={heightError}
        />
      </div>
      <p className="text-xs text-fg-muted">
        Images keep their proportions and are never enlarged. Metadata such as location is removed.
      </p>

      <ToolError message={error} />
      <div>
        <Button
          onClick={convert}
          disabled={busy || files.length === 0 || Boolean(widthError || heightError)}
        >
          {busy ? 'Converting…' : 'Convert'}
        </Button>
      </div>

      {outputs.length > 0 ? (
        <section aria-labelledby="image-results" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-4">
            <h2 id="image-results" className="text-sm font-semibold">
              Results
            </h2>
            {outputs.length > 1 ? (
              <Button variant="secondary" size="sm" onClick={downloadAll}>
                Download all (ZIP)
              </Button>
            ) : null}
          </div>
          <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
            {outputs.map((output, i) => {
              const change = Math.round((1 - output.blob.size / output.before) * 100);
              return (
                <li
                  key={`${output.name}-${i}`}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3"
                >
                  <span className="min-w-0 flex-1 truncate text-sm">{output.name}</span>
                  <span className="font-mono text-xs text-fg-muted tabular-nums">
                    {output.width}×{output.height} · {formatBytes(output.before)} →{' '}
                    {formatBytes(output.blob.size)} (
                    {change >= 0 ? `${change}% smaller` : `${-change}% larger`})
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => downloadBlob(output.blob, output.name)}
                  >
                    Download<span className="sr-only"> {output.name}</span>
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
