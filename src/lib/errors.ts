/** Typed errors (CLAUDE.md conventions). Callers map them to friendly messages. */

export type EntitlementFeature = 'projects.create';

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
