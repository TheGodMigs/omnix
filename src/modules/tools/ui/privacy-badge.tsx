import { ShieldCheck } from 'lucide-react';

export function PrivacyBadge({ handlesFiles }: { handlesFiles: boolean }) {
  return (
    <p className="inline-flex w-fit items-center gap-2 rounded-sm border border-success/40 px-2 py-1 font-mono text-xs text-fg">
      <ShieldCheck aria-hidden="true" strokeWidth={1.5} className="size-4 text-success" />
      {handlesFiles ? 'Runs on your device · files never uploaded' : 'Runs on your device'}
    </p>
  );
}
