'use server';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Route } from 'next';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireEntitlement } from '@/lib/entitlements';
import { EntitlementError } from '@/lib/errors';
import { RULES, rateLimit } from '@/lib/rate-limit';
import type { RateLimitRule } from '@/lib/rate-limit/rules';
import { createSupabaseServerClient, getCurrentUser } from '@/lib/supabase/server';
import { emptyBusinessPlan } from '@/modules/planner';
import { emptyInvoiceDraft, invoiceTitle, type SaveAsProjectResult } from '@/modules/tools';
import {
  PROJECT_TYPES,
  copyTitle,
  parseProjectData,
  projectHref,
  projectIdSchema,
  projectTitleSchema,
  projectTypeSchema,
  type ProjectSummary,
} from './model';

type Failure = { ok: false; error: string; limitReached?: boolean };
/** updatedAt is the project's new version, so an open editor's autosave stays in step. */
export type ProjectActionResult = { ok: true; updatedAt?: string } | Failure;
export type SaveResult =
  | { ok: true; updatedAt: string }
  | { ok: false; conflict: true }
  | { ok: false; conflict?: false; error: string };

const SIGNED_OUT: Failure = { ok: false, error: 'Your session has ended. Sign in again.' };
const TOO_MANY: Failure = { ok: false, error: 'Too many changes. Try again in a few minutes.' };
const NOT_FOUND: Failure = { ok: false, error: 'That project no longer exists.' };

/** Signed-in, rate-limited Supabase client acting as the user (RLS applies). */
async function session(
  rule: RateLimitRule,
): Promise<{ failure: Failure } | { failure: null; supabase: SupabaseClient; userId: string }> {
  const user = await getCurrentUser();
  if (!user) return { failure: SIGNED_OUT };
  const limited = await rateLimit([{ rule, key: user.id }]);
  if (!limited.ok) return { failure: TOO_MANY };
  return { failure: null, supabase: await createSupabaseServerClient(), userId: user.id };
}

function limitMessage(cap: number | string | null): Failure {
  return {
    ok: false,
    limitReached: true,
    error: `You’ve used all ${cap ?? 'the'} saved projects on your plan. Delete one to make room, or compare plans to save more.`,
  };
}

/** Maps the database's plan-limit error (the backstop) to a message with an upgrade path. */
function limitFailure(error: { hint?: string; message: string }): Failure | null {
  if (error.hint !== 'projects_limit') return null;
  return limitMessage(/\((\d+)\)/.exec(error.message)?.[1] ?? null);
}

/** History records which project, never its content. Best effort: it must not block work. */
async function recordActivity(
  supabase: SupabaseClient,
  kind: 'project.created' | 'project.edited',
  id: string,
) {
  await supabase.from('activity_events').insert({ kind, subject_type: 'project', subject_id: id });
}

function revalidateProjects(id?: string) {
  revalidatePath('/app/projects');
  revalidatePath('/app');
  if (id) revalidatePath(`/app/projects/${id}`);
}

async function insertProject(
  { supabase, userId }: { supabase: SupabaseClient; userId: string },
  row: { type: string; title: string; data: unknown; schema_version: number },
): Promise<{ id: string } | Failure> {
  try {
    await requireEntitlement(userId, 'projects.create');
  } catch (error) {
    if (error instanceof EntitlementError) return limitMessage(error.limit);
    throw error;
  }
  const { data, error } = await supabase.from('projects').insert(row).select('id').single();
  if (error) {
    return limitFailure(error) ?? { ok: false, error: 'The project couldn’t be saved. Try again.' };
  }
  const id = String(data.id);
  await recordActivity(supabase, 'project.created', id);
  revalidateProjects();
  return { id };
}

const createInput = z.object({ type: z.literal('invoice'), data: z.unknown() });

/** Saves tool output as a new project, then opens it. */
export async function createProject(raw: {
  type: 'invoice';
  data: unknown;
}): Promise<SaveAsProjectResult> {
  const parsed = createInput.safeParse(raw);
  if (!parsed.success) return { error: 'This can’t be saved as a project.' };
  const s = await session(RULES.projectChangeByUser);
  if (s.failure) return s.failure;

  const { type } = parsed.data;
  let data;
  try {
    data = parseProjectData(type, parsed.data.data);
  } catch {
    return { error: 'Some fields are too long to save. Shorten them and try again.' };
  }
  const result = await insertProject(s, {
    type,
    title: invoiceTitle(data),
    data,
    schema_version: PROJECT_TYPES[type].schemaVersion,
  });
  if ('ok' in result) return result;
  redirect(projectHref(result.id));
}

/** Starts a blank invoice project (the "New invoice" button). */
export async function createBlankInvoice(): Promise<ProjectActionResult> {
  const s = await session(RULES.projectChangeByUser);
  if (s.failure) return s.failure;
  const result = await insertProject(s, {
    type: 'invoice',
    title: 'Untitled invoice',
    data: emptyInvoiceDraft(new Date().toISOString().slice(0, 10)),
    schema_version: PROJECT_TYPES.invoice.schemaVersion,
  });
  if ('ok' in result) return result;
  redirect(projectHref(result.id));
}

/** Starts a blank business plan (the "New business plan" button and palette action). */
export async function createBlankBusinessPlan(): Promise<ProjectActionResult> {
  const s = await session(RULES.projectChangeByUser);
  if (s.failure) return s.failure;
  const result = await insertProject(s, {
    type: 'business_plan',
    title: 'Untitled business plan',
    data: emptyBusinessPlan(),
    schema_version: PROJECT_TYPES.business_plan.schemaVersion,
  });
  if ('ok' in result) return result;
  redirect(projectHref(result.id));
}

const saveInput = z.object({
  id: projectIdSchema,
  expectedUpdatedAt: z.string().min(1).max(64),
  data: z.unknown(),
});

/**
 * Autosave. Writes only if the project is unchanged since `expectedUpdatedAt`; otherwise
 * reports a conflict so edits from another tab or device are never silently overwritten.
 */
export async function saveProjectData(raw: {
  id: string;
  expectedUpdatedAt: string;
  data: unknown;
}): Promise<SaveResult> {
  const parsed = saveInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: 'This project can’t be saved.' };
  const s = await session(RULES.projectSaveByUser);
  if (s.failure) return s.failure;
  const { supabase } = s;
  const { id, expectedUpdatedAt } = parsed.data;

  const { data: current, error: readError } = await supabase
    .from('projects')
    .select('type, updated_at')
    .eq('id', id)
    .maybeSingle();
  if (readError) return { ok: false, error: 'Couldn’t save. Check your connection.' };
  if (!current) return NOT_FOUND;
  const type = projectTypeSchema.safeParse(current.type);
  if (!type.success) return { ok: false, error: 'This project can’t be edited here.' };

  let data;
  try {
    data = parseProjectData(type.data, parsed.data.data);
  } catch {
    return { ok: false, error: 'Some fields are too long to save.' };
  }

  const { data: updated, error } = await supabase
    .from('projects')
    .update({ data })
    .eq('id', id)
    .eq('updated_at', expectedUpdatedAt)
    .select('updated_at')
    .maybeSingle();
  if (error) return { ok: false, error: 'Couldn’t save. Check your connection.' };
  if (!updated) return { ok: false, conflict: true };

  // One "edited" entry per project per half hour keeps history readable during autosave.
  const since = new Date(Date.now() - 30 * 60_000).toISOString();
  const { count } = await supabase
    .from('activity_events')
    .select('id', { count: 'exact', head: true })
    .eq('kind', 'project.edited')
    .eq('subject_id', id)
    .gte('created_at', since);
  if (count === 0) await recordActivity(supabase, 'project.edited', id);

  return { ok: true, updatedAt: String(updated.updated_at) };
}

const renameInput = z.object({ id: projectIdSchema, title: projectTitleSchema });

export async function renameProject(raw: {
  id: string;
  title: string;
}): Promise<ProjectActionResult> {
  const parsed = renameInput.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the name.' };
  }
  const s = await session(RULES.projectChangeByUser);
  if (s.failure) return s.failure;
  const { data, error } = await s.supabase
    .from('projects')
    .update({ title: parsed.data.title })
    .eq('id', parsed.data.id)
    .select('updated_at');
  if (error) return { ok: false, error: 'The project couldn’t be renamed. Try again.' };
  if (data.length === 0) return NOT_FOUND;
  revalidateProjects(parsed.data.id);
  return { ok: true, updatedAt: String(data[0]?.updated_at) };
}

/** Copies a project (counts toward the plan limit), then opens the copy. */
export async function duplicateProject(rawId: string): Promise<ProjectActionResult> {
  const id = projectIdSchema.safeParse(rawId);
  if (!id.success) return NOT_FOUND;
  const s = await session(RULES.projectChangeByUser);
  if (s.failure) return s.failure;
  const { data: source, error } = await s.supabase
    .from('projects')
    .select('type, title, data, schema_version')
    .eq('id', id.data)
    .maybeSingle();
  if (error) return { ok: false, error: 'The project couldn’t be copied. Try again.' };
  if (!source) return NOT_FOUND;
  const type = projectTypeSchema.safeParse(source.type);
  if (!type.success) return { ok: false, error: 'This project can’t be copied here.' };

  const result = await insertProject(s, {
    type: type.data,
    title: copyTitle(String(source.title)),
    data: parseProjectData(type.data, source.data),
    schema_version: Number(source.schema_version),
  });
  if ('ok' in result) return result;
  if (type.data === 'business_plan') {
    // A plan's text lives in its sections; copy them too (owner and versions are new).
    const { data: sections } = await s.supabase
      .from('plan_sections')
      .select('section_key, content, locked, generated_by')
      .eq('project_id', id.data);
    if (sections?.length) {
      const { error: copyError } = await s.supabase
        .from('plan_sections')
        .insert(sections.map((row) => ({ ...row, project_id: result.id })));
      if (copyError) {
        await s.supabase.from('projects').delete().eq('id', result.id);
        return { ok: false, error: 'The project couldn’t be copied. Try again.' };
      }
    }
  }
  redirect(projectHref(result.id));
}

const archiveInput = z.object({ id: projectIdSchema, archived: z.boolean() });

export async function setProjectArchived(raw: {
  id: string;
  archived: boolean;
}): Promise<ProjectActionResult> {
  const parsed = archiveInput.safeParse(raw);
  if (!parsed.success) return NOT_FOUND;
  const s = await session(RULES.projectChangeByUser);
  if (s.failure) return s.failure;
  const { data, error } = await s.supabase
    .from('projects')
    .update({ archived_at: parsed.data.archived ? new Date().toISOString() : null })
    .eq('id', parsed.data.id)
    .select('updated_at');
  if (error) return { ok: false, error: 'The project couldn’t be updated. Try again.' };
  if (data.length === 0) return NOT_FOUND;
  revalidateProjects(parsed.data.id);
  return { ok: true, updatedAt: String(data[0]?.updated_at) };
}

/** Permanently deletes a project, then returns to the list. */
export async function deleteProject(rawId: string): Promise<ProjectActionResult> {
  const id = projectIdSchema.safeParse(rawId);
  if (!id.success) return NOT_FOUND;
  const s = await session(RULES.projectChangeByUser);
  if (s.failure) return s.failure;
  const { error } = await s.supabase.from('projects').delete().eq('id', id.data);
  if (error) return { ok: false, error: 'The project couldn’t be deleted. Try again.' };
  revalidateProjects(id.data);
  redirect('/app/projects?notice=deleted' as Route);
}

/** Project search for the command palette (Postgres full-text, owner-only via RLS). */
export async function searchProjects(rawQuery: string): Promise<ProjectSummary[]> {
  const query = z.string().trim().min(1).max(200).safeParse(rawQuery);
  if (!query.success) return [];
  const s = await session(RULES.projectSearchByUser);
  if (s.failure) return [];
  const { data, error } = await s.supabase.rpc('search_user_content', {
    q: query.data,
    max_results: 8,
  });
  if (error) return [];
  const rows = z
    .array(
      z.object({
        id: z.uuid(),
        type: projectTypeSchema,
        title: z.string(),
        updated_at: z.string(),
      }),
    )
    .safeParse(data);
  if (!rows.success) return [];
  return rows.data.map((row) => ({
    id: row.id,
    type: row.type,
    title: row.title,
    archived: false,
    updatedAt: row.updated_at,
  }));
}
