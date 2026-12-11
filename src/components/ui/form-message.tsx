import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/cn';

/** Form-level status, announced to screen readers. */
export function FormMessage({ tone, children }: { tone: 'error' | 'success'; children: string }) {
  const Icon = tone === 'error' ? AlertCircle : CheckCircle2;
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2 rounded-md border px-3 py-2.5 text-sm',
        tone === 'error' ? 'border-danger/50 text-fg' : 'border-success/50 text-fg',
      )}
    >
      <Icon
        aria-hidden="true"
        strokeWidth={1.5}
        className={cn('mt-0.5 size-4 shrink-0', tone === 'error' ? 'text-danger' : 'text-success')}
      />
      <span>{children}</span>
    </div>
  );
}
