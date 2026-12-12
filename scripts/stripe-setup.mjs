#!/usr/bin/env node
// Creates (or checks) OMNIX's Stripe products, monthly prices and Customer Portal settings,
// using the Stripe CLI login on this machine. Safe to run repeatedly.
//
//   node scripts/stripe-setup.mjs           # the Stripe account/sandbox the CLI is logged in to
//   node scripts/stripe-setup.mjs --live    # live mode (at launch)
//
// Prices come from the `plans` table (rule 9), read through Supabase's public API using
// NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (env or .env.local).
// Each price gets the lookup key `omnix_<plan>_monthly`, which the app uses to find it.
// Stripe prices cannot change amount: if a plan's price changes, this script creates a new
// price and moves the lookup key to it (existing subscribers keep their old price).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const live = process.argv.includes('--live');

// Stripe tax category, required by Managed Payments / Stripe Tax. Founder default (2026-12-12):
// "Software as a service (SaaS) - business use". Personal use is txcd_10103000.
const TAX_CODE = 'txcd_10103001';

function env(name) {
  if (process.env[name]) return process.env[name];
  if (!existsSync('.env.local')) return undefined;
  return new RegExp(`^${name}=(.+)$`, 'm').exec(readFileSync('.env.local', 'utf8'))?.[1]?.trim();
}

function stripe(args) {
  const out = execFileSync('stripe', [...args, ...(live ? ['--live'] : [])], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return JSON.parse(out);
}

const url = env('NEXT_PUBLIC_SUPABASE_URL');
const key = env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
if (!url || !key)
  throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');

const response = await fetch(`${url}/rest/v1/plans?select=id,name,tagline,price_cents,currency`, {
  headers: { apikey: key },
});
if (!response.ok) throw new Error(`Could not read plans (${response.status})`);
const paid = (await response.json()).filter((plan) => plan.price_cents > 0);

const portalProducts = [];
for (const plan of paid) {
  const lookupKey = `omnix_${plan.id}_monthly`;
  const products = stripe(['products', 'search', '--query', `metadata['omnix_plan']:'${plan.id}'`]);
  const product =
    products.data[0] ??
    stripe([
      'products',
      'create',
      '--name',
      `OMNIX ${plan.name}`,
      '--description',
      plan.tagline,
      '-d',
      `metadata[omnix_plan]=${plan.id}`,
      '-d',
      `tax_code=${TAX_CODE}`,
    ]);
  const taxCode = typeof product.tax_code === 'string' ? product.tax_code : product.tax_code?.id;
  if (taxCode !== TAX_CODE) {
    stripe(['products', 'update', product.id, '-d', `tax_code=${TAX_CODE}`]);
  }

  const existing = stripe(['prices', 'list', '-d', `lookup_keys[]=${lookupKey}`]).data[0];
  let price = existing;
  if (
    !existing ||
    existing.unit_amount !== plan.price_cents ||
    existing.currency !== plan.currency ||
    existing.recurring?.interval !== 'month'
  ) {
    price = stripe([
      'prices',
      'create',
      '--product',
      product.id,
      '--currency',
      plan.currency,
      '--unit-amount',
      String(plan.price_cents),
      '-d',
      'recurring[interval]=month',
      '--lookup-key',
      lookupKey,
      '-d',
      'transfer_lookup_key=true',
      '-d',
      `metadata[omnix_plan]=${plan.id}`,
    ]);
  }
  portalProducts.push({ product: product.id, price: price.id });
  console.log(
    `${plan.name}: ${price.id} (${lookupKey}, ${plan.price_cents / 100} ${plan.currency}/month)`,
  );
}

// Customer Portal: change plan (prorated), cancel at period end, update card, see invoices.
const portalArgs = [
  '-d',
  'business_profile[headline]=Manage your OMNIX subscription',
  '-d',
  'features[invoice_history][enabled]=true',
  '-d',
  'features[payment_method_update][enabled]=true',
  '-d',
  'features[subscription_cancel][enabled]=true',
  '-d',
  'features[subscription_cancel][mode]=at_period_end',
  '-d',
  'features[subscription_update][enabled]=true',
  '-d',
  'features[subscription_update][default_allowed_updates][]=price',
  '-d',
  'features[subscription_update][proration_behavior]=create_prorations',
  ...portalProducts.flatMap(({ product, price }, index) => [
    '-d',
    `features[subscription_update][products][${index}][product]=${product}`,
    '-d',
    `features[subscription_update][products][${index}][prices][]=${price}`,
  ]),
];
const configurations = stripe([
  'billing_portal',
  'configurations',
  'list',
  '-d',
  'active=true',
]).data;
const current = configurations.find((c) => c.is_default) ?? configurations[0];
const portal = current
  ? stripe(['billing_portal', 'configurations', 'update', current.id, ...portalArgs])
  : stripe(['billing_portal', 'configurations', 'create', ...portalArgs]);
console.log(`Customer Portal: ${portal.id}${portal.is_default ? ' (default)' : ''}`);
