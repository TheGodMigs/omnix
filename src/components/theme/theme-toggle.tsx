'use client';

import { useId, useSyncExternalStore } from 'react';
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { ThemePreference } from './theme';
import { readPreference, subscribe, writePreference } from './theme-store';

const OPTIONS: ReadonlyArray<{ value: ThemePreference; label: string; Icon: LucideIcon }> = [
  { value: 'system', label: 'System theme', Icon: Monitor },
  { value: 'light', label: 'Light theme', Icon: Sun },
  { value: 'dark', label: 'Dark theme', Icon: Moon },
];

/** Three-way theme switch built on native radio inputs (arrow keys work for free). */
export function ThemeToggle({ className }: { className?: string }) {
  const name = useId();
  const preference = useSyncExternalStore(subscribe, readPreference, () => 'system' as const);

  return (
    <fieldset
      className={cn(
        'inline-flex items-center gap-0.5 rounded-md border border-line bg-surface p-0.5',
        className,
      )}
    >
      <legend className="sr-only">Colour theme</legend>
      {OPTIONS.map(({ value, label, Icon }) => (
        <label
          key={value}
          title={label}
          className={cn(
            'relative grid size-7 cursor-pointer place-items-center rounded-sm text-fg-muted',
            'transition-colors duration-(--motion-fast) hover:text-fg',
            'has-checked:bg-raised has-checked:text-fg',
            'has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-accent',
          )}
        >
          <input
            type="radio"
            name={name}
            value={value}
            checked={preference === value}
            onChange={() => writePreference(value)}
            className="sr-only"
          />
          <Icon aria-hidden="true" className="size-4" strokeWidth={1.5} />
          <span className="sr-only">{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
