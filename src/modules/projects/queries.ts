import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  projectIdSchema,
  projectRowSchema,
  summarise,
  type ProjectRow,
  type ProjectSummary,
} from './model';

const SUMMARY_COLUMNS = 'id, type, title, archived_at, created_at, updated_at';
const summaryRow = projectRowSchema.omit({ data: true, schema_version: true });

/** The signed-in user's projects, most recently edited first. RLS limits rows to the owner. */
export async function listProjects(
  view: 'active' | 'archived' = 'active',
  limit = 200,
): Promise<ProjectSummary[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from('projects')
    .select(SUMMARY_COLUMNS)
    .order('updated_at', { ascending: false })
    .limit(limit);
  query = view === 'active' ? query.is('archived_at', null) : query.not('archived_at', 'is', null);
  const { data, error } = await query;
  if (error) throw new Error('Could not load projects');
  return summaryRow.array().parse(data).map(summarise);
}

/** Active and archived projects both count toward the plan limit. */
export async function countProjects(): Promise<number> {
  const supabase = await createSupabaseServerClient();
  const { count, error } = await supabase
    .from('projects')
    .select('id', { count: 'exact', head: true });
  if (error) throw new Error('Could not count projects');
  return count ?? 0;
}

/** One project, or null when it does not exist or belongs to someone else. */
export async function getProject(id: string): Promise<ProjectRow | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('projects')
    .select(`${SUMMARY_COLUMNS}, data, schema_version`)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error('Could not load the project');
  return data ? projectRowSchema.parse(data) : null;
}

/** Current titles for the given ids (for activity history); missing ids were deleted. */
export async function projectTitles(ids: string[]): Promise<Map<string, string>> {
  // History rows are user-writable, so only well-formed ids reach the query.
  const valid = ids.filter((id) => projectIdSchema.safeParse(id).success);
  if (valid.length === 0) return new Map();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from('projects').select('id, title').in('id', valid);
  if (error) throw new Error('Could not load project titles');
  return new Map(data.map((row) => [row.id as string, row.title as string]));
}
