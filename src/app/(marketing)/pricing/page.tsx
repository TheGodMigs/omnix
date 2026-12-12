import type { Metadata } from 'next';
import { ButtonLink } from '@/components/ui/button';
import { billingConfigured, stripeTestMode } from '@/lib/stripe';
import { PlanCard, describeLimits, formatPrice, getPublicPlans } from '@/modules/billing';

export const metadata: Metadata = {
  title: 'Pricing',
  description: 'OMNIX plans: Free, Plus and Pro. Monthly pricing in USD.',
};

export default async function PricingPage() {
  const plans = await getPublicPlans();
  const rows = plans.map((plan) => describeLimits(plan.limits));
  const labels = rows[0]?.map((row) => row.label) ?? [];
  const open = billingConfigured();

  return (
    <div className="container-page flex flex-col gap-12 py-20">
      <header className="flex max-w-[60ch] flex-col gap-3">
        <p className="label">Pricing</p>
        <h1 className="text-4xl font-semibold">Plans that add room, not friction</h1>
        <p className="text-fg-muted">
          Every plan includes the core file tools, processed on your device. Paid plans add capacity
          for projects, AI and history. Prices are in USD, billed monthly, plus sales tax or VAT
          where it applies; cancel any time.{' '}
          {open
            ? stripeTestMode()
              ? 'Payments are in test mode during the preview: no real card is charged.'
              : 'Payments are handled securely by Stripe.'
            : 'Subscriptions open when OMNIX launches; no payment is taken today.'}
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-3">
        {plans.map((plan) => (
          <PlanCard key={plan.id} plan={plan} highlighted={plan.id === 'pro'}>
            {open && plan.id !== 'free' ? (
              <ButtonLink
                href="/app/billing"
                variant={plan.id === 'pro' ? 'primary' : 'secondary'}
                className="w-full"
              >
                Choose {plan.name}
              </ButtonLink>
            ) : null}
          </PlanCard>
        ))}
      </div>

      <section aria-labelledby="compare-heading" className="flex flex-col gap-4">
        <h2 id="compare-heading" className="text-2xl font-semibold">
          Compare plans
        </h2>
        <div
          role="region"
          aria-labelledby="compare-heading"
          tabIndex={0}
          className="overflow-x-auto rounded-lg border border-line"
        >
          <table className="w-full min-w-[36rem] border-collapse text-sm">
            <caption className="sr-only">Plan limits compared</caption>
            <thead className="bg-raised">
              <tr>
                <th scope="col" className="label px-4 py-3 text-left font-normal">
                  Feature
                </th>
                {plans.map((plan) => (
                  <th key={plan.id} scope="col" className="px-4 py-3 text-left font-semibold">
                    {plan.name}{' '}
                    <span className="font-mono font-normal text-fg-muted">{formatPrice(plan)}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {labels.map((label, index) => (
                <tr key={label}>
                  <th scope="row" className="px-4 py-3 text-left font-normal text-fg-muted">
                    {label}
                  </th>
                  {rows.map((row, planIndex) => (
                    <td key={plans[planIndex]?.id} className="px-4 py-3 font-mono tabular-nums">
                      {row[index]?.value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-fg-muted">
          AI credits measure AI usage across OMNIX and reset each billing period. Limits may change
          before launch; any change will be shown here first.
        </p>
      </section>
    </div>
  );
}
