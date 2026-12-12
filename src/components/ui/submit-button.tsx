'use client';

import { useFormStatus } from 'react-dom';
import type { ReactNode } from 'react';
import { Button, type ButtonStyleProps } from './button';

/** Submit button that disables itself and reports progress while its form is pending. */
export function SubmitButton({
  children,
  pendingLabel,
  className,
  disabled = false,
  ...style
}: ButtonStyleProps & {
  children: ReactNode;
  pendingLabel: string;
  className?: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      aria-disabled={pending || disabled}
      disabled={pending || disabled}
      className={className}
      {...style}
    >
      {pending ? pendingLabel : children}
    </Button>
  );
}
