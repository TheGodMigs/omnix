import { ButtonLink } from '@/components/ui/button';
import { RegisterMark } from '@/components/ui/register-mark';

export default function NotFound() {
  return (
    <main id="main" className="grid flex-1 place-items-center px-6 py-24">
      <div className="flex max-w-md flex-col items-center gap-5 text-center">
        <RegisterMark className="size-8 text-accent" />
        <p className="label">Error 404</p>
        <h1 className="text-3xl font-semibold">This page doesn’t exist</h1>
        <p className="text-fg-muted">The link may be broken, or the page may have moved.</p>
        <ButtonLink href="/">Back to home</ButtonLink>
      </div>
    </main>
  );
}
