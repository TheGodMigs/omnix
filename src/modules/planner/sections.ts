/** The sections of a business plan (PRODUCT §5.8), in reading order. */
export const PLAN_SECTIONS = [
  {
    key: 'executive_summary',
    title: 'Executive summary',
    brief:
      'Summarise the business in a few short paragraphs: what it offers, for whom, why now, how it makes money and what the founder needs next.',
  },
  {
    key: 'problem_solution',
    title: 'Problem and solution',
    brief:
      'Describe the customer problem concretely, how people cope today, and how this offer solves it better.',
  },
  {
    key: 'market',
    title: 'Market',
    brief:
      'Define the target customers and segments. Do not invent market sizes or statistics: explain how the founder can estimate the market and which sources to check.',
  },
  {
    key: 'competition',
    title: 'Competition',
    brief:
      'Describe the kinds of alternatives customers use (including doing nothing) and how to position against them. Name competitors only if the founder named them.',
  },
  {
    key: 'business_model',
    title: 'Business model',
    brief:
      'Explain how the business makes money: pricing approach, revenue streams and the main costs. Label any number that is an assumption.',
  },
  {
    key: 'go_to_market',
    title: 'Go-to-market',
    brief:
      'Lay out how the first customers will be reached and won: channels, message, first experiments and what to measure.',
  },
  {
    key: 'operations',
    title: 'Operations',
    brief:
      'Describe how the business runs day to day: key activities, tools, suppliers or partners, and who does what.',
  },
  {
    key: 'financial_assumptions',
    title: 'Financial assumptions',
    brief:
      'List the key financial assumptions as a simple table or list (prices, costs, volumes, timing), each clearly marked as an assumption to validate. No projections presented as facts.',
  },
  {
    key: 'risks',
    title: 'Risks',
    brief: 'List the main risks (market, execution, financial, legal) with a mitigation for each.',
  },
  {
    key: 'plan_30_60_90',
    title: '30/60/90-day plan',
    brief:
      'Give concrete actions for the first 30, 60 and 90 days, each with a measurable outcome.',
  },
] as const;

export type PlanSectionKey = (typeof PLAN_SECTIONS)[number]['key'];
export type PlanSectionDef = (typeof PLAN_SECTIONS)[number];

export const SECTION_KEYS = PLAN_SECTIONS.map((s) => s.key) as [
  PlanSectionKey,
  ...PlanSectionKey[],
];

export function sectionDef(key: string): PlanSectionDef | undefined {
  return PLAN_SECTIONS.find((s) => s.key === key);
}
