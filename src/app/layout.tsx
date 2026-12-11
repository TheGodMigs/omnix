import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { headers } from 'next/headers';
import { themeInitScript } from '@/components/theme/theme';
import { ThemeWatcher } from '@/components/theme/theme-watcher';
import { SkipLink } from '@/components/ui/skip-link';
import { publicEnv } from '@/lib/env';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.NEXT_PUBLIC_SITE_URL),
  title: { default: 'OMNIX', template: '%s · OMNIX' },
  description:
    'OMNIX brings practical tools, AI business planning and your projects into one private, unified platform.',
  applicationName: 'OMNIX',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f9fafb' },
    { media: '(prefers-color-scheme: dark)', color: '#111318' },
  ],
};

export default async function RootLayout({ children }: LayoutProps<'/'>) {
  // Per-request nonce from src/proxy.ts; reading headers also makes rendering dynamic,
  // which nonce-based CSP requires.
  const nonce = (await headers()).get('x-nonce') ?? undefined;

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} antialiased`}
    >
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-dvh flex-col bg-canvas text-fg">
        <SkipLink />
        {children}
        <ThemeWatcher />
      </body>
    </html>
  );
}
