import { handleGenerate } from '@/modules/planner/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// A section usually streams in well under a minute.
export const maxDuration = 120;

/** Writes one business-plan section with AI, streamed as NDJSON (see modules/planner). */
export function POST(request: Request) {
  return handleGenerate(request);
}
