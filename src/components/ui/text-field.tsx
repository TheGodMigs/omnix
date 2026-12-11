import { useId, type ComponentProps } from 'react';
import { cn } from '@/lib/cn';

type TextFieldProps = Omit<ComponentProps<'input'>, 'id'> & {
  label: string;
  error?: string;
  description?: string;
};

/** Labelled input with linked description and error text (aria-describedby). */
export function TextField({ label, error, description, className, ...props }: TextFieldProps) {
  const id = useId();
  const descriptionId = description ? `${id}-description` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={[descriptionId, errorId].filter(Boolean).join(' ') || undefined}
        className={cn(
          'h-10 rounded-md border bg-surface px-3 text-sm text-fg placeholder:text-fg-faint',
          'transition-colors duration-(--motion-fast)',
          error ? 'border-danger' : 'border-line-strong hover:border-fg-faint',
        )}
        {...props}
      />
      {description ? (
        <p id={descriptionId} className="text-xs text-fg-muted">
          {description}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
