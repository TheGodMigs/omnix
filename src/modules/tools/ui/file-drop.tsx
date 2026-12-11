'use client';

import { useId, useState, type DragEvent } from 'react';
import { Upload } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * File picker built on a native <input type="file"> (keyboard and screen-reader
 * friendly) with drag-and-drop on top. Files stay in memory in this tab.
 */
export function FileDrop({
  accept,
  multiple = false,
  label,
  hint,
  onFiles,
  disabled = false,
}: {
  accept: string;
  multiple?: boolean;
  label: string;
  hint: string;
  onFiles: (files: File[]) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const [dragging, setDragging] = useState(false);

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    const files = Array.from(event.dataTransfer.files);
    if (files.length) onFiles(multiple ? files : files.slice(0, 1));
  };

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={cn(
        'relative flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-10 text-center',
        'transition-colors duration-(--motion-fast)',
        dragging ? 'border-accent bg-accent-subtle' : 'border-line-strong bg-surface',
        'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent',
        disabled && 'opacity-50',
      )}
    >
      <Upload aria-hidden="true" strokeWidth={1.5} className="size-6 text-fg-muted" />
      <label htmlFor={id} className="cursor-pointer text-sm font-medium text-fg">
        {label}
        <span className="block text-xs font-normal text-fg-muted">{hint}</span>
      </label>
      <input
        id={id}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        className="absolute inset-0 cursor-pointer opacity-0"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length) onFiles(files);
          event.target.value = '';
        }}
      />
    </div>
  );
}
