'use client';

import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { formatBytes } from '@/lib/download';

/** Ordered file list with move up/down and remove — keyboard operable, no drag required. */
export function FileList({
  files,
  onChange,
  reorderable = false,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  reorderable?: boolean;
}) {
  const move = (from: number, to: number) => {
    const next = [...files];
    const [item] = next.splice(from, 1);
    if (item) next.splice(to, 0, item);
    onChange(next);
  };

  return (
    <ol className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
      {files.map((file, index) => (
        <li
          key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
          className="flex items-center gap-3 px-4 py-2.5"
        >
          <span className="w-6 font-mono text-xs text-fg-faint tabular-nums">{index + 1}</span>
          <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
          <span className="font-mono text-xs text-fg-muted tabular-nums">
            {formatBytes(file.size)}
          </span>
          {reorderable ? (
            <>
              <IconButton
                label={`Move ${file.name} up`}
                disabled={index === 0}
                onClick={() => move(index, index - 1)}
              >
                <ArrowUp aria-hidden="true" strokeWidth={1.5} className="size-4" />
              </IconButton>
              <IconButton
                label={`Move ${file.name} down`}
                disabled={index === files.length - 1}
                onClick={() => move(index, index + 1)}
              >
                <ArrowDown aria-hidden="true" strokeWidth={1.5} className="size-4" />
              </IconButton>
            </>
          ) : null}
          <IconButton
            label={`Remove ${file.name}`}
            onClick={() => onChange(files.filter((_, i) => i !== index))}
          >
            <X aria-hidden="true" strokeWidth={1.5} className="size-4" />
          </IconButton>
        </li>
      ))}
    </ol>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-8 place-items-center rounded-md text-fg-muted hover:bg-raised hover:text-fg disabled:opacity-30"
    >
      {children}
    </button>
  );
}
