import type { FieldErrors } from './schemas';

export type FormState =
  | { status: 'idle' }
  | {
      status: 'error';
      message?: string;
      fieldErrors?: FieldErrors;
      /** Echoed non-secret values so the form keeps what the user typed. */
      values?: Record<string, string>;
    }
  | { status: 'success'; message: string };

export const IDLE: FormState = { status: 'idle' };
