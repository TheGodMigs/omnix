'use client';

import { Star } from 'lucide-react';
import { useOptimistic, useState, useTransition } from 'react';
import { cn } from '@/lib/cn';
import { setToolFavorite } from './actions';

export function FavoriteButton({
  slug,
  name,
  initial,
  compact = false,
}: {
  slug: string;
  name: string;
  initial: boolean;
  compact?: boolean;
}) {
  const [saved, setSaved] = useState(initial);
  const [optimistic, setOptimistic] = useOptimistic(saved);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const toggle = () => {
    const next = !optimistic;
    setError(null);
    startTransition(async () => {
      setOptimistic(next);
      const result = await setToolFavorite({ slug, favorite: next });
      if (result.ok) setSaved(result.favorite);
      else setError(result.error);
    });
  };

  const label = optimistic ? `Remove ${name} from favorites` : `Add ${name} to favorites`;
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={toggle}
        aria-pressed={optimistic}
        aria-label={compact ? label : undefined}
        title={compact ? label : undefined}
        disabled={pending}
        className={cn(
          'inline-flex items-center gap-2 rounded-md text-sm transition-colors duration-(--motion-fast)',
          compact ? 'size-8 justify-center' : 'h-8 border border-line-strong px-3',
          optimistic ? 'text-accent' : 'text-fg-muted hover:text-fg',
          'hover:bg-raised',
        )}
      >
        <Star
          aria-hidden="true"
          strokeWidth={1.5}
          className={cn('size-4', optimistic && 'fill-current')}
        />
        {compact ? null : optimistic ? 'Favorited' : 'Favorite'}
      </button>
      {error ? (
        <span role="alert" className="max-w-56 text-right text-xs text-danger">
          {error}
        </span>
      ) : null}
    </span>
  );
}
