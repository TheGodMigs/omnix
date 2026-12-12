import { AIProviderError } from '@/lib/errors';
import type { AIEvent, AIProvider, AIRequest } from '../types';

/** Put this in a prompt to make the fake adapter fail part-way (to test refunds). */
export const FAKE_FAIL_MARKER = '[fake:fail]';

/**
 * TEST-ONLY adapter (CLAUDE.md rule 1). It never calls a model: it streams a fixed text that
 * says plainly it is test output. lib/ai only selects it on a local stack with OMNIX_AI_FAKE=1,
 * so it cannot be chosen on Vercel or against a hosted database.
 */
export function createFakeProvider(delayMs = 15): AIProvider {
  return {
    id: 'fake',
    async *stream(req: AIRequest): AsyncIterable<AIEvent> {
      const prompt = req.system + req.messages.map((m) => m.content).join('\n');
      const task = /Write the "([^"]+)" section/.exec(prompt)?.[1] ?? 'requested';
      const text = [
        `Test output from the local fake AI adapter for the ${task} section.`,
        '',
        '- No AI model was called to write this.',
        '- It exists so automated tests can check streaming, saving and credits.',
      ].join('\n');
      const chunks = text.match(/[\s\S]{1,24}/g) ?? [];
      for (const [i, chunk] of chunks.entries()) {
        if (req.signal?.aborted) throw new AIProviderError('aborted');
        if (i === 2 && prompt.includes(FAKE_FAIL_MARKER)) {
          throw new AIProviderError('unavailable', 'Fake adapter failure (test)');
        }
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        yield { type: 'text', text: chunk };
      }
      yield {
        type: 'usage',
        input: Math.ceil(prompt.length / 4),
        output: Math.ceil(text.length / 4),
      };
    },
  };
}
