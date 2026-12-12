import type { Route } from 'next';
import { z } from 'zod';
import { businessPlanDataSchema } from '@/modules/planner';
import { invoiceDraftSchema } from '@/modules/tools';

/** Project types. A business plan's sections live in plan_sections (modules/planner). */
export const PROJECT_TYPES = {
  invoice: { label: 'Invoice', schemaVersion: 1, data: invoiceDraftSchema },
  business_plan: { label: 'Business plan', schemaVersion: 1, data: businessPlanDataSchema },
} as const;

export type ProjectType = keyof typeof PROJECT_TYPES;

export const projectTypeSchema = z.enum(Object.keys(PROJECT_TYPES) as [ProjectType]);
export const projectIdSchema = z.uuid();
export const projectTitleSchema = z
  .string()
  .trim()
  .min(1, 'Give the project a name.')
  .max(200, 'Use 200 characters or fewer.');

/** Validates and normalises a project's data for its type (rule 5: JSON from projects.data). */
export function parseProjectData<T extends ProjectType>(
  type: T,
  data: unknown,
): z.output<(typeof PROJECT_TYPES)[T]['data']> {
  return PROJECT_TYPES[type].data.parse(data) as z.output<(typeof PROJECT_TYPES)[T]['data']>;
}

/** A row as stored. Unknown types (from a newer release) are rejected when read. */
export const projectRowSchema = z.object({
  id: z.uuid(),
  type: projectTypeSchema,
  title: z.string(),
  data: z.unknown(),
  schema_version: z.number().int(),
  archived_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

export type ProjectRow = z.output<typeof projectRowSchema>;

export type ProjectSummary = {
  id: string;
  type: ProjectType;
  title: string;
  archived: boolean;
  updatedAt: string;
};

export const summarise = (row: Omit<ProjectRow, 'data' | 'schema_version'>): ProjectSummary => ({
  id: row.id,
  type: row.type,
  title: row.title,
  archived: row.archived_at !== null,
  updatedAt: row.updated_at,
});

export const projectHref = (id: string) => `/app/projects/${id}` as Route;

/** "Copy of X", kept within the title limit. */
export const copyTitle = (title: string) => `Copy of ${title}`.slice(0, 200).trim();

/** The portable JSON export of a project (no ids: it describes the content only). */
export function exportProject(row: ProjectRow) {
  return {
    format: 'omnix.project',
    formatVersion: 1,
    type: row.type,
    schemaVersion: row.schema_version,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    data: parseProjectData(row.type, row.data),
  };
}
