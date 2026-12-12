import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { aiConfigured, creditLedger, getAllowance, routeFor, runMetered } from '@/lib/ai';
import { requireEntitlement } from '@/lib/entitlements';
import { AIProviderError, CreditLimitError, EntitlementError } from '@/lib/errors';
import { RULES, rateLimit } from '@/lib/rate-limit';
import { isSameOrigin } from '@/lib/security/origin';
import { createSupabaseServerClient, getCurrentUser } from '@/lib/supabase/server';
import { intakeReady, SECTION_MAX } from './model';
import { buildSectionPrompt, SECTION_PROMPT_VERSION } from './prompts/section-v1';
import { loadPlan } from './queries';
import { PLAN_SECTIONS, sectionDef } from './sections';
import { generateRequestSchema, type StreamErrorCode, type StreamEvent } from './stream-protocol';

const MESSAGES: Record<StreamErrorCode, string> = {
  signed_out: 'Your session has ended. Sign in again.',
  invalid: 'That request isn’t valid. Reload the page and try again.',
  not_found: 'That plan no longer exists.',
  locked: 'This section is locked. Unlock it to write it again.',
  intake: 'Describe your idea first: every section is written from it.',
  not_configured: 'AI writing isn’t available right now.',
  rate_limited: 'That’s a lot of requests in a short time. Try again in a few minutes.',
  allowance:
    'You’ve used this month’s AI allowance. It renews with your next period, or compare plans for more.',
  daily: 'You’ve reached today’s AI limit. Try again tomorrow.',
  refused:
    'The AI declined to write this section. Try rewording your answers. You weren’t charged.',
  unavailable: 'The AI service didn’t respond. You weren’t charged. Try again in a moment.',
};

const NDJSON = {
  'content-type': 'application/x-ndjson; charset=utf-8',
  'cache-control': 'no-store',
};

function errorResponse(code: StreamErrorCode, status: number): Response {
  const event: StreamEvent = { type: 'error', code, message: MESSAGES[code] };
  return new Response(`${JSON.stringify(event)}\n`, { status, headers: NDJSON });
}

/** Writes the generated text, unless the section was locked meanwhile. Returns its version. */
async function storeSection(
  supabase: SupabaseClient,
  projectId: string,
  key: string,
  content: string,
  generatedBy: string,
): Promise<string> {
  const values = { content: content.slice(0, SECTION_MAX), generated_by: generatedBy };
  const { data, error } = await supabase
    .from('plan_sections')
    .update(values)
    .eq('project_id', projectId)
    .eq('section_key', key)
    .eq('locked', false)
    .select('updated_at')
    .maybeSingle();
  if (error) throw new Error('Could not save the section');
  if (data) return String(data.updated_at);
  const inserted = await supabase
    .from('plan_sections')
    .insert({ project_id: projectId, section_key: key, ...values })
    .select('updated_at')
    .single();
  // A duplicate here means the section exists and is locked.
  if (inserted.error) throw new Error('Could not save the section');
  return String(inserted.data.updated_at);
}

/**
 * POST /api/ai/planner: writes one section with AI and streams it back. Flow (ARCHITECTURE
 * §3.3): same-origin → auth → validate → rate limit → entitlement → reserve credits → stream →
 * save → settle. Any failure before the text is saved refunds the credits.
 */
export async function handleGenerate(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return errorResponse('invalid', 403);
  const user = await getCurrentUser();
  if (!user) return errorResponse('signed_out', 401);

  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 2048) return errorResponse('invalid', 413);
    body = JSON.parse(raw);
  } catch {
    return errorResponse('invalid', 400);
  }
  const parsed = generateRequestSchema.safeParse(body);
  const section = parsed.success ? sectionDef(parsed.data.section) : undefined;
  if (!parsed.success || !section) return errorResponse('invalid', 400);

  if (!aiConfigured()) return errorResponse('not_configured', 503);
  if (!(await rateLimit([{ rule: RULES.aiGenerateByUser, key: user.id }])).ok) {
    return errorResponse('rate_limited', 429);
  }
  try {
    await requireEntitlement(user.id, 'ai.generate');
  } catch (error) {
    if (error instanceof EntitlementError) return errorResponse('allowance', 403);
    throw error;
  }

  const supabase = await createSupabaseServerClient();
  const plan = await loadPlan(supabase, parsed.data.projectId);
  if (!plan) return errorResponse('not_found', 404);
  if (!intakeReady(plan.data.intake)) return errorResponse('intake', 400);
  if (plan.sections.find((s) => s.key === section.key)?.locked) {
    return errorResponse('locked', 409);
  }

  const contents = new Map(plan.sections.map((s) => [s.key, s.content]));
  const prompt = buildSectionPrompt({
    section,
    intake: plan.data.intake,
    others: PLAN_SECTIONS.filter((s) => s.key !== section.key).map((s) => ({
      title: s.title,
      content: contents.get(s.key) ?? '',
    })),
  });
  const route = routeFor('planner.section');
  const generatedBy = `ai:${route.provider.id}/${route.model}@${SECTION_PROMPT_VERSION}`;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: StreamEvent) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          // The visitor left; the request is still settled below.
        }
      };
      try {
        const { result, credits } = await runMetered(creditLedger(), route.provider, {
          userId: user.id,
          feature: 'planner.section',
          model: route.model,
          maxTokens: route.maxTokens,
          effort: route.effort,
          system: prompt.system,
          messages: [{ role: 'user', content: prompt.user }],
          signal: request.signal,
          onText: (text) => send({ type: 'text', text }),
          commit: async (text) => ({
            content: text.slice(0, SECTION_MAX),
            updatedAt: await storeSection(supabase, plan.id, section.key, text, generatedBy),
          }),
        });
        // History records which plan, never the text. Best effort.
        await supabase.from('activity_events').insert({
          kind: 'planner.section_generated',
          subject_type: 'project',
          subject_id: plan.id,
        });
        const remaining = await getAllowance(supabase, user.id)
          .then((a) => a.remaining)
          .catch(() => null);
        send({
          type: 'done',
          content: result.content,
          updatedAt: result.updatedAt,
          credits,
          remaining,
        });
      } catch (error) {
        const code: StreamErrorCode | null =
          error instanceof CreditLimitError
            ? error.kind
            : error instanceof AIProviderError
              ? error.reason === 'aborted'
                ? null
                : error.reason
              : 'unavailable';
        if (!(error instanceof CreditLimitError || error instanceof AIProviderError)) {
          // Never log prompts or output: only what kind of failure it was.
          console.error(
            'Planner generation failed:',
            error instanceof Error ? error.name : 'unknown',
          );
        }
        if (code) send({ type: 'error', code, message: MESSAGES[code] });
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed by a cancelled request.
        }
      }
    },
  });

  return new Response(stream, { headers: { ...NDJSON, 'x-accel-buffering': 'no' } });
}
