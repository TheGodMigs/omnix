import { useId, type ComponentProps } from 'react';
import { cn } from '@/lib/cn';

export function CheckboxField({
  label,
  className,
  ...props
}: Omit<ComponentProps<'input'>, 'id' | 'type'> & { label: string }) {
  const id = useId();
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <input id={id} type="checkbox" className="size-4 accent-(--accent)" {...props} />
      <label htmlFor={id} className="text-sm">
        {label}
      </label>
    </div>
  );
}
