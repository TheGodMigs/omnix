import { AIProviderError } from '@/lib/errors';
import {
  costMicrousd,
  creditsFor,
  estimateTokens,
  reservationFor,
  type AIFeature,
} from './pricing';
import type { AIMessage, AIProvider } from './types';

/** Credit bookkeeping, backed by the database functions ai_reserve / ai_settle / ai_fail. */
export type MeterDeps = {
  /** Holds the worst-case credits. Throws CreditLimitError when the user has too few. */
  reserve(input: {
    userId: string;
    feature: AIFeature;
    provider: string;
    model: string;
    credits: number;
  }): Promise<string>;
  /** Charges the actual credits, once. Returns null if already settled or refunded. */
  settle(
    usageId: string,
    usage: { input: number; output: number; costMicrousd: number; credits: number },
  ): Promise<number | null>;
  /** Refunds the reservation in full, once. */
  fail(usageId: string): Promise<boolean>;
};

export type MeteredRequest<T> = {
  userId: string;
  feature: AIFeature;
  model: string;
  maxTokens: number;
  effort?: 'low' | 'medium' | 'high';
  system: string;
  messages: AIMessage[];
  signal?: AbortSignal;
  onText?: (text: string) => void;
  /** Stores the finished text. If it throws, the request is refunded. */
  commit: (text: string) => Promise<T>;
};

/**
 * One metered AI request (ARCHITECTURE §3.3): reserve the worst case → stream → commit the
 * result → settle the actual usage, releasing the rest. A provider failure, or a failure to
 * store the result, refunds the reservation. A request the visitor cancels part-way is
 * charged for what it had produced (estimated), since the provider charges us for it too.
 */
export async function runMetered<T>(
  deps: MeterDeps,
  provider: AIProvider,
  req: MeteredRequest<T>,
): Promise<{ result: T; credits: number }> {
  const inputChars = req.system.length + req.messages.reduce((n, m) => n + m.content.length, 0);
  const usageId = await deps.reserve({
    userId: req.userId,
    feature: req.feature,
    provider: provider.id,
    model: req.model,
    credits: reservationFor(req.model, inputChars, req.maxTokens),
  });

  let text = '';
  let usage: { input: number; output: number } | null = null;
  try {
    for await (const event of provider.stream({
      model: req.model,
      system: req.system,
      messages: req.messages,
      maxTokens: req.maxTokens,
      effort: req.effort,
      signal: req.signal,
    })) {
      if (event.type === 'text') {
        text += event.text;
        req.onText?.(event.text);
      } else {
        usage = { input: event.input, output: event.output };
      }
    }
    if (!usage) throw new AIProviderError('unavailable', 'The provider reported no usage');
    if (!text.trim()) throw new AIProviderError('unavailable', 'The provider returned no text');
  } catch (error) {
    const aborted =
      (error instanceof AIProviderError && error.reason === 'aborted') || req.signal?.aborted;
    if (aborted) {
      const input = Math.ceil(inputChars / 3) + 64;
      const output = text ? estimateTokens(text) : 0;
      const cost = costMicrousd(req.model, input, output);
      await deps.settle(usageId, { input, output, costMicrousd: cost, credits: creditsFor(cost) });
    } else {
      await deps.fail(usageId);
    }
    throw error;
  }

  let result: T;
  try {
    result = await req.commit(text);
  } catch (error) {
    await deps.fail(usageId);
    throw error;
  }
  const cost = costMicrousd(req.model, usage.input, usage.output);
  const charged = await deps.settle(usageId, {
    input: usage.input,
    output: usage.output,
    costMicrousd: cost,
    credits: creditsFor(cost),
  });
  return { result, credits: charged ?? 0 };
}
