import { z } from 'zod';

/** POST /api/ai/planner body. */
export const generateRequestSchema = z.object({
  projectId: z.uuid(),
  section: z.string().min(1).max(40),
});

/**
 * The generation response is newline-delimited JSON: text chunks as they arrive, then one
 * `done` or `error` line. Parsed with zod on the client (rule 5).
 */
export const streamEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), text: z.string() }),
  z.object({
    type: z.literal('done'),
    content: z.string(),
    updatedAt: z.string(),
    credits: z.number().int().nonnegative(),
    remaining: z.number().int().nonnegative().nullable(),
  }),
  z.object({
    type: z.literal('error'),
    message: z.string(),
    code: z.enum([
      'signed_out',
      'invalid',
      'not_found',
      'locked',
      'intake',
      'not_configured',
      'rate_limited',
      'allowance',
      'daily',
      'refused',
      'unavailable',
    ]),
  }),
]);

export type StreamEvent = z.infer<typeof streamEventSchema>;
export type StreamErrorCode = Extract<StreamEvent, { type: 'error' }>['code'];
