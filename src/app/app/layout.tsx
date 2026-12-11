import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { getCurrentUser } from '@/lib/supabase/server';
import { signOut } from '@/modules/auth';
import { AppFrame } from './app-frame';

export const metadata: Metadata = { robots: { index: false } };

export default async function AppLayout({ children }: LayoutProps<'/app'>) {
  // Defence in depth: the proxy already redirects signed-out visitors.
  const user = await getCurrentUser();
  if (!user) redirect('/sign-in?next=/app');

  return (
    <AppFrame
      topBar={
        <div className="flex items-center justify-end gap-3">
          <span className="hidden truncate text-sm text-fg-muted sm:inline">{user.email}</span>
          <form action={signOut}>
            <Button type="submit" variant="ghost" size="sm">
              Sign out
            </Button>
          </form>
        </div>
      }
    >
      {children}
    </AppFrame>
  );
}
