import { useId, type ComponentProps } from 'react';
import { cn } from '@/lib/cn';

export function TextareaField({
  label,
  error,
  className,
  ...props
}: Omit<ComponentProps<'textarea'>, 'id'> & { label: string; error?: string }) {
  const id = useId();
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        className={cn(
          'min-h-40 rounded-md border bg-surface px-3 py-2 font-mono text-sm text-fg placeholder:text-fg-faint',
          error ? 'border-danger' : 'border-line-strong hover:border-fg-faint',
        )}
        {...props}
      />
      {error ? (
        <p id={errorId} className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
