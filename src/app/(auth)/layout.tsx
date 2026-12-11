import Link from 'next/link';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Wordmark } from '@/components/ui/wordmark';

export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="container-page flex h-14 items-center justify-between">
        <Link href="/" aria-label="OMNIX home" className="rounded-sm">
          <Wordmark />
        </Link>
        <ThemeToggle />
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="grid flex-1 place-items-center px-5 py-12 outline-none"
      >
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
