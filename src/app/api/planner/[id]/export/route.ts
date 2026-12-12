import { handleExport } from '@/modules/planner/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Downloads a business plan as Markdown, PDF or DOCX (see modules/planner). */
export async function GET(request: Request, { params }: RouteContext<'/api/planner/[id]/export'>) {
  return handleExport(request, (await params).id);
}
