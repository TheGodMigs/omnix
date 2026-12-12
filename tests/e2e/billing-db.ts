import { execSync } from 'node:child_process';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Test setup only: writes billing rows straight into the LOCAL database with the local
 * stack's service-role key (a fixed local default, not a secret), the way the Stripe webhook
 * would. Real Stripe flows are covered by `pnpm test:stripe` (tests/stripe).
 */
let admin: SupabaseClient | undefined;

function localAdmin(): SupabaseClient {
  if (admin) return admin;
  let url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  let key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    const raw = execSync('pnpm exec supabase status -o json', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const status = JSON.parse(raw.slice(raw.indexOf('{'))) as {
      API_URL: string;
      SECRET_KEY: string;
    };
    url = status.API_URL;
    key = status.SECRET_KEY;
  }
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) {
    throw new Error('billing-db only writes to a local Supabase stack');
  }
  admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return admin;
}

async function userIdFor(email: string): Promise<string> {
  const { data, error } = await localAdmin().auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  const user = data.users.find((u) => u.email === email);
  if (!user) throw new Error(`No local user ${email}`);
  return user.id;
}

const DAY = 86_400_000;

/** Gives the user a subscription in the given state, as the webhook would store it. */
export async function setSubscription(
  email: string,
  plan: 'plus' | 'pro',
  status: 'active' | 'past_due' | 'canceled',
  options: { cancelAtPeriodEnd?: boolean; periodStartedDaysAgo?: number } = {},
) {
  const userId = await userIdFor(email);
  const start = Date.now() - (options.periodStartedDaysAgo ?? 3) * DAY;
  const db = localAdmin();
  const suffix = userId.replaceAll('-', '');
  const customer = await db
    .from('billing_customers')
    .upsert({ user_id: userId, stripe_customer_id: `cus_e2e${suffix}` }, { onConflict: 'user_id' });
  if (customer.error) throw customer.error;
  const { error } = await db.from('subscriptions').upsert(
    {
      id: `sub_e2e${suffix}`,
      user_id: userId,
      plan_id: plan,
      stripe_price_id: `price_e2e_${plan}`,
      status,
      current_period_start: new Date(start).toISOString(),
      current_period_end: new Date(start + 30 * DAY).toISOString(),
      cancel_at_period_end: options.cancelAtPeriodEnd ?? false,
      cancel_at: options.cancelAtPeriodEnd ? new Date(start + 30 * DAY).toISOString() : null,
    },
    { onConflict: 'id' },
  );
  if (error) throw error;
}

/** Creates `count` blank invoice projects for the user directly in the database. */
export async function addProjects(email: string, count: number) {
  const ownerId = await userIdFor(email);
  const rows = Array.from({ length: count }, (_, i) => ({
    owner_id: ownerId,
    type: 'invoice',
    title: `Seeded invoice ${i + 1}`,
    data: {},
  }));
  const { error } = await localAdmin().from('projects').insert(rows);
  if (error) throw error;
}
