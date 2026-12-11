'use client';

import { useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Modal side sheet built on the native <dialog> element: the browser provides focus
 * trapping, Escape to close, inert background and top-layer stacking with no injected
 * styles (keeps the strict CSP intact).
 */
export function Drawer({
  title,
  triggerLabel,
  triggerContent,
  triggerClassName,
  children,
}: {
  title: string;
  triggerLabel: string;
  triggerContent: ReactNode;
  triggerClassName?: string;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const close = () => dialogRef.current?.close();

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={triggerLabel}
        className={triggerClassName}
        onClick={() => dialogRef.current?.showModal()}
      >
        {triggerContent}
      </button>
      <dialog
        ref={dialogRef}
        aria-label={title}
        className={cn(
          'fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-[min(20rem,85vw)] max-w-none',
          'border-l border-line bg-surface p-0 text-fg shadow-overlay',
          'translate-x-0 opacity-100 transition-[translate,opacity,display,overlay] transition-discrete duration-(--motion-slow) ease-(--ease-enter)',
          'starting:open:translate-x-8 starting:open:opacity-0',
          'not-open:translate-x-8 not-open:opacity-0',
          'backdrop:bg-canvas/70 backdrop:backdrop-blur-[2px]',
        )}
        onClick={(event) => {
          // Backdrop click (the dialog box itself is the target), or any link inside.
          if (event.target === event.currentTarget) close();
          else if ((event.target as HTMLElement).closest('a')) close();
        }}
      >
        <div className="flex h-full flex-col">
          <div className="flex h-14 items-center justify-between border-b border-line px-4">
            <span className="label">{title}</span>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="grid size-9 place-items-center rounded-md text-fg-muted hover:bg-raised hover:text-fg"
            >
              <X aria-hidden="true" className="size-5" strokeWidth={1.5} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4">{children}</div>
        </div>
      </dialog>
    </>
  );
}
