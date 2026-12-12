/** Typed errors (CLAUDE.md conventions). Callers map them to friendly messages. */

export type EntitlementFeature = 'projects.create' | 'ai.generate' | 'export.pdf' | 'export.docx';

/** The user's plan does not allow this action (or they have used its allowance). */
export class EntitlementError extends Error {
  override name = 'EntitlementError';
  constructor(
    readonly feature: EntitlementFeature,
    /** The plan's limit that was reached, when there is one. */
    readonly limit: number | null = null,
  ) {
    super(`Not entitled to ${feature}${limit === null ? '' : ` (limit ${limit})`}`);
  }
}

/** An AI request was refused before it ran: the monthly allowance or daily ceiling is used up. */
export class CreditLimitError extends Error {
  override name = 'CreditLimitError';
  constructor(readonly kind: 'allowance' | 'daily') {
    super(kind === 'allowance' ? 'AI allowance used up' : 'Daily AI ceiling reached');
  }
}

/**
 * The AI provider did not produce a usable answer. `refused`: the model declined;
 * `unavailable`: network, rate limit or provider error; `aborted`: the visitor cancelled.
 */
export class AIProviderError extends Error {
  override name = 'AIProviderError';
  constructor(
    readonly reason: 'refused' | 'unavailable' | 'aborted',
    message = `AI request ${reason}`,
  ) {
    super(message);
  }
}
