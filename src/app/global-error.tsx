'use client';

import './globals.css';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="grid min-h-dvh place-items-center bg-canvas px-6 font-sans text-fg">
        <main role="alert" className="flex max-w-md flex-col items-center gap-5 text-center">
          <p className="label">Error</p>
          <h1 className="text-3xl font-semibold">OMNIX couldn’t load</h1>
          <p className="text-fg-muted">An unexpected error stopped the page from loading.</p>
          <button
            type="button"
            onClick={reset}
            className="h-10 rounded-md bg-accent px-4 text-sm font-medium text-accent-fg"
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
