import 'server-only';
import { z } from 'zod';
import { requireEntitlement } from '@/lib/entitlements';
import { EntitlementError } from '@/lib/errors';
import { RULES, rateLimit } from '@/lib/rate-limit';
import { createSupabaseServerClient, getCurrentUser } from '@/lib/supabase/server';
import { renderPlanDocx, renderPlanPdf } from './export-server';
import { exportFileName, planToMarkdown } from './markdown';
import { loadPlan } from './queries';

export const EXPORT_FORMATS = ['markdown', 'pdf', 'docx'] as const;

const FORMATS = {
  markdown: { extension: 'md', type: 'text/markdown; charset=utf-8' },
  pdf: { extension: 'pdf', type: 'application/pdf' },
  docx: {
    extension: 'docx',
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
} as const;

const json = (status: number, error: string) =>
  Response.json({ error }, { status, headers: { 'cache-control': 'no-store' } });

/**
 * GET /api/planner/[id]/export?format=…: the plan as a file. Markdown on every plan; PDF and
 * DOCX need a plan that includes them (checked here on the server, rule 3).
 */
export async function handleExport(request: Request, rawId: string): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return json(401, 'Your session has ended. Sign in again.');
  const id = z.uuid().safeParse(rawId);
  const format = z.enum(EXPORT_FORMATS).safeParse(new URL(request.url).searchParams.get('format'));
  if (!id.success || !format.success) return json(400, 'That export isn’t available.');

  if (format.data !== 'markdown') {
    try {
      await requireEntitlement(user.id, format.data === 'pdf' ? 'export.pdf' : 'export.docx');
    } catch (error) {
      if (error instanceof EntitlementError) {
        return json(403, 'PDF and Word export are part of the Pro plan.');
      }
      throw error;
    }
  }
  if (!(await rateLimit([{ rule: RULES.exportByUser, key: user.id }])).ok) {
    return json(429, 'Too many exports. Try again in a few minutes.');
  }

  const plan = await loadPlan(await createSupabaseServerClient(), id.data);
  if (!plan) return json(404, 'That plan no longer exists.');
  if (!plan.sections.some((s) => s.content.trim())) {
    return json(409, 'Write at least one section before exporting.');
  }

  const spec = FORMATS[format.data];
  const body =
    format.data === 'markdown'
      ? new TextEncoder().encode(planToMarkdown(plan.title, plan.sections))
      : format.data === 'pdf'
        ? await renderPlanPdf(plan.title, plan.sections)
        : await renderPlanDocx(plan.title, plan.sections);
  const name = exportFileName(plan.title, spec.extension);
  return new Response(body as BodyInit, {
    headers: {
      'content-type': spec.type,
      'content-disposition': `attachment; filename="${name}"`,
      'cache-control': 'no-store',
    },
  });
}
