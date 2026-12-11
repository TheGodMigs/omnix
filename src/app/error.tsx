'use client';

import { RegisterMark } from '@/components/ui/register-mark';
import { Button } from '@/components/ui/button';

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main id="main" className="grid flex-1 place-items-center px-6 py-24">
      <div role="alert" className="flex max-w-md flex-col items-center gap-5 text-center">
        <RegisterMark className="size-8 text-danger" />
        <p className="label">Error</p>
        <h1 className="text-3xl font-semibold">Something went wrong</h1>
        <p className="text-fg-muted">
          The page hit an unexpected error. Try again, and if it keeps happening, come back later.
        </p>
        <Button onClick={reset}>Try again</Button>
      </div>
    </main>
  );
}
