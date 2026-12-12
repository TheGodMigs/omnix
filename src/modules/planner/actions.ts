'use server';

import { z } from 'zod';
import { RULES, rateLimit } from '@/lib/rate-limit';
import { createSupabaseServerClient, getCurrentUser } from '@/lib/supabase/server';
import { sectionContentSchema, sectionKeySchema } from './model';

export type SectionSaveResult =
  | { ok: true; updatedAt: string }
  | { ok: false; conflict: true }
  | { ok: false; conflict?: false; error: string };

const SIGNED_OUT = { ok: false, error: 'Your session has ended. Sign in again.' } as const;
const TOO_MANY = { ok: false, error: 'Too many changes. Try again in a few minutes.' } as const;

async function signedIn() {
  const user = await getCurrentUser();
  if (!user) return null;
  return { user, supabase: await createSupabaseServerClient() };
}

const saveInput = z.object({
  projectId: z.uuid(),
  key: sectionKeySchema,
  content: sectionContentSchema,
  /** The version the editor started from; null when the section has never been saved. */
  expectedUpdatedAt: z.string().min(1).max(64).nullable(),
});

/**
 * Saves a section edited by hand. Like autosave it only writes over the version the editor
 * started from, so a newer version (another tab, a fresh generation) is never overwritten.
 * Locked sections are read-only until unlocked.
 */
export async function saveSection(raw: z.input<typeof saveInput>): Promise<SectionSaveResult> {
  const parsed = saveInput.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'This section can’t be saved.' };
  }
  const s = await signedIn();
  if (!s) return SIGNED_OUT;
  if (!(await rateLimit([{ rule: RULES.projectSaveByUser, key: s.user.id }])).ok) return TOO_MANY;
  const { projectId, key, content, expectedUpdatedAt } = parsed.data;

  if (expectedUpdatedAt === null) {
    const { data, error } = await s.supabase
      .from('plan_sections')
      .insert({ project_id: projectId, section_key: key, content, generated_by: 'user' })
      .select('updated_at')
      .maybeSingle();
    if (error?.code === '23505') return { ok: false, conflict: true };
    if (error || !data) return { ok: false, error: 'The section couldn’t be saved. Try again.' };
    return { ok: true, updatedAt: String(data.updated_at) };
  }

  const { data, error } = await s.supabase
    .from('plan_sections')
    .update({ content, generated_by: 'user' })
    .eq('project_id', projectId)
    .eq('section_key', key)
    .eq('updated_at', expectedUpdatedAt)
    .eq('locked', false)
    .select('updated_at')
    .maybeSingle();
  if (error) return { ok: false, error: 'The section couldn’t be saved. Try again.' };
  if (!data) return { ok: false, conflict: true };
  return { ok: true, updatedAt: String(data.updated_at) };
}

const lockInput = z.object({ projectId: z.uuid(), key: sectionKeySchema, locked: z.boolean() });

/** Locks a section (it can then not be regenerated or edited) or unlocks it. */
export async function setSectionLocked(raw: z.input<typeof lockInput>): Promise<SectionSaveResult> {
  const parsed = lockInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: 'This section can’t be changed.' };
  const s = await signedIn();
  if (!s) return SIGNED_OUT;
  if (!(await rateLimit([{ rule: RULES.projectChangeByUser, key: s.user.id }])).ok) return TOO_MANY;
  const { projectId, key, locked } = parsed.data;

  const { data, error } = await s.supabase
    .from('plan_sections')
    .update({ locked })
    .eq('project_id', projectId)
    .eq('section_key', key)
    .select('updated_at')
    .maybeSingle();
  if (error) return { ok: false, error: 'The section couldn’t be changed. Try again.' };
  if (data) return { ok: true, updatedAt: String(data.updated_at) };

  // Never saved yet: create it (empty) in the requested state.
  const inserted = await s.supabase
    .from('plan_sections')
    .insert({ project_id: projectId, section_key: key, locked })
    .select('updated_at')
    .maybeSingle();
  if (inserted.error || !inserted.data) {
    return { ok: false, error: 'The section couldn’t be changed. Try again.' };
  }
  return { ok: true, updatedAt: String(inserted.data.updated_at) };
}
