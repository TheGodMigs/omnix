'use client';

import { streamEventSchema, type StreamEvent } from './stream-protocol';

export type GenerateOutcome =
  | Extract<StreamEvent, { type: 'done' }>
  | Extract<StreamEvent, { type: 'error' }>
  | { type: 'stopped' };

const UNAVAILABLE: GenerateOutcome = {
  type: 'error',
  code: 'unavailable',
  message:
    'The connection was lost before the section finished. Check your connection and try again.',
};

/**
 * Calls POST /api/ai/planner and reads its NDJSON stream, passing text to `onText` as it
 * arrives. Every line is validated (rule 5).
 */
export async function requestSection(
  input: { projectId: string; section: string },
  onText: (text: string) => void,
  signal: AbortSignal,
): Promise<GenerateOutcome> {
  let response: Response;
  try {
    response = await fetch('/api/ai/planner', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    });
  } catch {
    return signal.aborted ? { type: 'stopped' } : UNAVAILABLE;
  }
  if (!response.body) return UNAVAILABLE;

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      let newline = buffer.indexOf('\n');
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf('\n');
        if (!line) continue;
        let json: unknown;
        try {
          json = JSON.parse(line);
        } catch {
          continue;
        }
        const event = streamEventSchema.safeParse(json);
        if (!event.success) continue;
        if (event.data.type === 'text') onText(event.data.text);
        else return event.data;
      }
    }
  } catch {
    return signal.aborted ? { type: 'stopped' } : UNAVAILABLE;
  }
  return signal.aborted ? { type: 'stopped' } : UNAVAILABLE;
}
