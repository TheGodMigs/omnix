import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { AIProviderError } from '@/lib/errors';
import type { AIEvent, AIProvider, AIRequest } from '../types';

/**
 * Anthropic (Claude) adapter. The key lives only in server env vars (rule 4). Anthropic does
 * not train on API inputs by default; zero data retention needs a separate agreement.
 */
export function createAnthropicProvider(apiKey: string): AIProvider {
  const client = new Anthropic({ apiKey, maxRetries: 2, timeout: 90_000 });

  return {
    id: 'anthropic',
    async *stream(req: AIRequest): AsyncIterable<AIEvent> {
      let stream;
      try {
        stream = client.messages.stream(
          {
            model: req.model,
            max_tokens: req.maxTokens,
            system: req.system,
            messages: req.messages,
            ...(req.effort ? { output_config: { effort: req.effort } } : {}),
          },
          { signal: req.signal },
        );
        for await (const event of stream) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            yield { type: 'text', text: event.delta.text };
          }
        }
        const message = await stream.finalMessage();
        if (message.stop_reason === 'refusal') {
          throw new AIProviderError('refused', 'The model declined this request');
        }
        const usage = message.usage;
        yield {
          type: 'usage',
          input:
            (usage.input_tokens ?? 0) +
            (usage.cache_creation_input_tokens ?? 0) +
            (usage.cache_read_input_tokens ?? 0),
          output: usage.output_tokens,
        };
      } catch (error) {
        if (error instanceof AIProviderError) throw error;
        if (error instanceof Anthropic.APIUserAbortError || req.signal?.aborted) {
          throw new AIProviderError('aborted');
        }
        if (error instanceof Anthropic.APIError) {
          // Status only: messages can echo request details.
          throw new AIProviderError('unavailable', `Anthropic API error ${error.status ?? ''}`);
        }
        throw new AIProviderError('unavailable', 'Anthropic request failed');
      }
    },
  };
}
