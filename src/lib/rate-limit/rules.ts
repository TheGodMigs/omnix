export type RateLimitRule = {
  /** Stable identifier, part of the storage key. */
  id: string;
  limit: number;
  windowSeconds: number;
};

/** Auth limits sit in front of Supabase's own per-IP limits (which see only our server's IP). */
export const RULES = {
  signInByIp: { id: 'sign-in:ip', limit: 20, windowSeconds: 600 },
  signInByEmail: { id: 'sign-in:email', limit: 8, windowSeconds: 600 },
  signUpByIp: { id: 'sign-up:ip', limit: 10, windowSeconds: 3600 },
  resetByIp: { id: 'reset:ip', limit: 10, windowSeconds: 3600 },
  resetByEmail: { id: 'reset:email', limit: 3, windowSeconds: 3600 },
  confirmByIp: { id: 'confirm:ip', limit: 30, windowSeconds: 600 },
  passwordUpdateByUser: { id: 'password-update:user', limit: 5, windowSeconds: 600 },
  // Product writes: generous, only there to stop scripted abuse of the database.
  activityByUser: { id: 'activity:user', limit: 240, windowSeconds: 3600 },
  favoritesByUser: { id: 'favorites:user', limit: 120, windowSeconds: 3600 },
  activityClearByUser: { id: 'activity-clear:user', limit: 10, windowSeconds: 3600 },
  // Autosave runs about once a second while typing, so saves get the most room.
  projectSaveByUser: { id: 'project-save:user', limit: 2400, windowSeconds: 3600 },
  projectChangeByUser: { id: 'project-change:user', limit: 120, windowSeconds: 3600 },
  projectSearchByUser: { id: 'project-search:user', limit: 600, windowSeconds: 3600 },
  // Each checkout or portal visit calls Stripe's API.
  billingByUser: { id: 'billing:user', limit: 30, windowSeconds: 3600 },
  // AI requests cost money; credits are the real limit, this stops scripted bursts.
  aiGenerateByUser: { id: 'ai-generate:user', limit: 60, windowSeconds: 3600 },
  exportByUser: { id: 'export:user', limit: 60, windowSeconds: 3600 },
} as const satisfies Record<string, RateLimitRule>;
