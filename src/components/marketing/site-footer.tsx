import Link from 'next/link';
import { Wordmark } from '@/components/ui/wordmark';

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="container-page flex flex-col gap-6 py-10 text-sm text-fg-muted md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-2">
          <Wordmark />
          <p>Tools, planning and projects in one private platform.</p>
        </div>
        <nav aria-label="Footer">
          <ul className="flex gap-6">
            <li>
              <Link href="/pricing" className="hover:text-fg">
                Pricing
              </Link>
            </li>
          </ul>
        </nav>
        <p className="font-mono text-xs">© {new Date().getFullYear()} OMNIX</p>
      </div>
    </footer>
  );
}
