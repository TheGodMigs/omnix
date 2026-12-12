import { z } from 'zod';
import { SECTION_KEYS } from './sections';

/** The founder's answers that every section is written from. */
export const INTAKE_FIELDS = [
  {
    key: 'idea',
    label: 'The idea',
    hint: 'What are you building or selling, in a sentence or two?',
  },
  {
    key: 'customer',
    label: 'Customer',
    hint: 'Who buys it? Be as specific as you can.',
  },
  {
    key: 'problem',
    label: 'Problem',
    hint: 'What problem does it solve for them, and how do they deal with it today?',
  },
  {
    key: 'model',
    label: 'Business model',
    hint: 'How will you make money? Prices you have in mind, if any.',
  },
  {
    key: 'resources',
    label: 'Resources',
    hint: 'Your time, budget, skills, team and anything else you already have.',
  },
] as const;

export type IntakeKey = (typeof INTAKE_FIELDS)[number]['key'];

export const INTAKE_MAX = 2000;

const intakeText = z.string().max(INTAKE_MAX, `Use ${INTAKE_MAX} characters or fewer.`);

export const intakeSchema = z.object({
  idea: intakeText.default(''),
  customer: intakeText.default(''),
  problem: intakeText.default(''),
  model: intakeText.default(''),
  resources: intakeText.default(''),
});

export type Intake = z.output<typeof intakeSchema>;

/** projects.data for a business plan. The sections themselves live in plan_sections. */
export const businessPlanDataSchema = z.object({
  intake: intakeSchema.default(intakeSchema.parse({})),
});

export type BusinessPlanData = z.output<typeof businessPlanDataSchema>;

export const emptyBusinessPlan = (): BusinessPlanData => businessPlanDataSchema.parse({});

/** Generation needs at least the idea. */
export const intakeReady = (intake: Intake) => intake.idea.trim().length > 0;

export const SECTION_MAX = 30000;

export const sectionKeySchema = z.enum(SECTION_KEYS);
export const sectionContentSchema = z
  .string()
  .max(SECTION_MAX, `Sections can be up to ${SECTION_MAX.toLocaleString('en-US')} characters.`);

/** A stored section (rule 5: validated when read). Unknown keys are dropped by the caller. */
export const sectionRowSchema = z.object({
  section_key: z.string(),
  content: z.string(),
  locked: z.boolean(),
  generated_by: z.string().nullable(),
  updated_at: z.string(),
});

export type PlanSection = {
  key: (typeof SECTION_KEYS)[number];
  content: string;
  locked: boolean;
  /** 'ai' when the current text came from a model, 'user' when typed or edited by hand. */
  source: 'ai' | 'user' | null;
  updatedAt: string | null;
};

export function toPlanSections(rows: z.output<typeof sectionRowSchema>[]): PlanSection[] {
  const byKey = new Map(rows.map((r) => [r.section_key, r]));
  return SECTION_KEYS.map((key) => {
    const row = byKey.get(key);
    return {
      key,
      content: row?.content ?? '',
      locked: row?.locked ?? false,
      source: row?.generated_by ? (row.generated_by.startsWith('ai:') ? 'ai' : 'user') : null,
      updatedAt: row?.updated_at ?? null,
    };
  });
}
