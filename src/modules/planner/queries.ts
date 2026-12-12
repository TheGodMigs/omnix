import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import {
  businessPlanDataSchema,
  sectionRowSchema,
  toPlanSections,
  type PlanSection,
} from './model';

const SECTION_COLUMNS = 'section_key, content, locked, generated_by, updated_at';

/** A plan's sections in order (RLS: only the owner's rows are visible). */
export async function listSections(
  supabase: SupabaseClient,
  projectId: string,
): Promise<PlanSection[]> {
  const { data, error } = await supabase
    .from('plan_sections')
    .select(SECTION_COLUMNS)
    .eq('project_id', projectId);
  if (error) throw new Error('Could not load the plan sections');
  return toPlanSections(sectionRowSchema.array().parse(data));
}

const planRow = z.object({
  id: z.uuid(),
  type: z.literal('business_plan'),
  title: z.string(),
  data: z.unknown(),
});

/** A business plan the user owns, with its intake and sections; null if not found. */
export async function loadPlan(supabase: SupabaseClient, projectId: string) {
  const { data, error } = await supabase
    .from('projects')
    .select('id, type, title, data')
    .eq('id', projectId)
    .eq('type', 'business_plan')
    .maybeSingle();
  if (error) throw new Error('Could not load the plan');
  if (!data) return null;
  const row = planRow.parse(data);
  return {
    id: row.id,
    title: row.title,
    data: businessPlanDataSchema.parse(row.data),
    sections: await listSections(supabase, row.id),
  };
}
