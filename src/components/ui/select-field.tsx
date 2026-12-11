import { useId, type ComponentProps } from 'react';
import { cn } from '@/lib/cn';

export function SelectField({
  label,
  options,
  className,
  ...props
}: Omit<ComponentProps<'select'>, 'id'> & {
  label: string;
  options: ReadonlyArray<{ value: string; label: string }>;
}) {
  const id = useId();
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        className="h-10 rounded-md border border-line-strong bg-surface px-3 text-sm text-fg hover:border-fg-faint"
        {...props}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
