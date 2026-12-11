import { cn } from '@/lib/cn';
import { RegisterMark } from './register-mark';

/** Typographic wordmark used until final brand assets arrive (DESIGN_SYSTEM.md §10). */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-fg', className)}>
      <RegisterMark className="size-5 text-accent" />
      <span className="text-base font-semibold tracking-[0.08em]">OMNIX</span>
    </span>
  );
}
