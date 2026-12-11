import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button';
import { RegisterMark } from '@/components/ui/register-mark';
import { PlanCard, getPublicPlans } from '@/modules/billing';

const FIRST_RELEASE = [
  {
    title: 'Private file tools',
    body: 'PDF merge and split, image compression and conversion, QR codes, invoices and more. Files are processed in your browser and never uploaded.',
  },
  {
    title: 'AI business planner',
    body: 'Go from idea to a structured plan section by section: market, model, go-to-market, risks and a 30/60/90-day plan. Edit, regenerate or lock any section.',
  },
  {
    title: 'Projects that persist',
    body: 'Business plans and invoices saved to your account, with autosave, archive and JSON export.',
  },
  {
    title: 'One search for everything',
    body: 'Press ⌘K or Ctrl K to find any tool, project or setting from anywhere.',
  },
  {
    title: 'Dashboard, favorites and history',
    body: 'Your recent work, starred tools and activity in one place. History records what you did, never what your files contained.',
  },
  {
    title: 'Simple, fair plans',
    body: 'A useful free tier and two paid plans that add capacity, not friction.',
  },
] as const;

const PLATFORM = [
  {
    name: 'OMNIX Tools',
    status: 'First release',
    body: 'Practical utilities that run on your device.',
  },
  {
    name: 'OMNIX AI',
    status: 'First release',
    body: 'AI features behind one account and one allowance.',
  },
  {
    name: 'OMNIX Workspace',
    status: 'First release',
    body: 'Persistent projects today; teams and sharing later.',
  },
  { name: 'OMX Credits', status: 'Planned', body: 'One usage currency across every OMNIX module.' },
  { name: 'OMNIX Launch', status: 'Planned', body: 'A guided path from plan to a live business.' },
  {
    name: 'OMNIX Marketplace',
    status: 'Planned',
    body: 'Templates and services from creators and operators.',
  },
] as const;

const PRINCIPLES = [
  {
    title: 'Private by default',
    body: 'If a task can run in your browser, it does. We keep only what you choose to save.',
  },
  {
    title: 'Real or not at all',
    body: 'Nothing on OMNIX pretends to work. Unfinished modules are labelled as planned.',
  },
  {
    title: 'One account, one memory',
    body: 'Favorites, history, projects and search work across every module.',
  },
] as const;

export default async function HomePage() {
  const plans = await getPublicPlans();

  return (
    <>
      <section className="border-b border-line">
        <div className="container-page grid gap-10 py-20 md:py-28 lg:grid-cols-[1.4fr_1fr] lg:items-end">
          <div className="flex flex-col gap-6">
            <Badge tone="accent" className="self-start">
              <RegisterMark className="size-3" /> In development
            </Badge>
            <h1 className="text-display font-semibold">
              One platform for building what comes next.
            </h1>
            <p className="max-w-[60ch] text-lg text-fg-muted">
              OMNIX brings practical tools, AI business planning and your projects together in one
              private, unified platform for entrepreneurs, creators and builders.
            </p>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="/sign-up" size="lg">
                Create a free account
              </ButtonLink>
              <ButtonLink href="/#first-release" variant="secondary" size="lg">
                See the first release
              </ButtonLink>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line">
            <Spec label="Status" value="In development" />
            <Spec label="Plans" value="Free · Plus · Pro" />
            <Spec label="File processing" value="On-device by design" />
            <Spec label="Themes" value="Light · Dark · System" />
          </dl>
        </div>
      </section>

      <Section
        id="first-release"
        label="First release"
        title="What we are building first"
        intro="Our first release covers the six areas below. Each one ships fully working, or not at all."
      >
        <ul className="grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {FIRST_RELEASE.map((item) => (
            <li key={item.title} className="flex flex-col gap-2 bg-surface p-6">
              <h3 className="font-semibold">{item.title}</h3>
              <p className="text-sm text-fg-muted">{item.body}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        id="platform"
        label="Platform"
        title="One ecosystem, built in stages"
        intro="OMNIX grows module by module. Everything shares one account, one history and one way of working."
      >
        <ul className="divide-y divide-line border-y border-line">
          {PLATFORM.map((module) => (
            <li
              key={module.name}
              className="grid gap-2 py-4 sm:grid-cols-[14rem_1fr_auto] sm:items-center sm:gap-6"
            >
              <h3 className="font-semibold">{module.name}</h3>
              <p className="text-sm text-fg-muted">{module.body}</p>
              <Badge tone={module.status === 'First release' ? 'accent' : 'neutral'}>
                {module.status}
              </Badge>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="principles" label="Principles" title="How OMNIX is built">
        <ul className="grid gap-8 md:grid-cols-3">
          {PRINCIPLES.map((principle) => (
            <li key={principle.title} className="flex flex-col gap-2 border-t border-line pt-4">
              <h3 className="font-semibold">{principle.title}</h3>
              <p className="text-sm text-fg-muted">{principle.body}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        id="pricing"
        label="Pricing"
        title="Start free. Upgrade for room to grow."
        intro="Subscriptions open when OMNIX launches. No payment is taken today."
      >
        <div className="grid gap-4 lg:grid-cols-3">
          {plans.map((plan) => (
            <PlanCard key={plan.id} plan={plan} highlighted={plan.id === 'pro'} />
          ))}
        </div>
      </Section>
    </>
  );
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 bg-surface p-4">
      <dt className="label">{label}</dt>
      <dd className="font-mono text-sm">{value}</dd>
    </div>
  );
}

function Section({
  id,
  label,
  title,
  intro,
  children,
}: {
  id: string;
  label: string;
  title: string;
  intro?: string;
  children: ReactNode;
}) {
  const headingId = `${id}-heading`;
  return (
    <section id={id} aria-labelledby={headingId} className="scroll-mt-20">
      <div className="container-page flex flex-col gap-8 pt-20 md:pt-24">
        <div className="flex max-w-[60ch] flex-col gap-3">
          <p className="label">{label}</p>
          <h2 id={headingId} className="text-3xl font-semibold">
            {title}
          </h2>
          {intro ? <p className="text-fg-muted">{intro}</p> : null}
        </div>
        {children}
      </div>
    </section>
  );
}
