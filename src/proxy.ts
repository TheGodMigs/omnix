import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isProtectedPath } from '@/lib/auth-routes';
import { buildCsp, generateNonce } from '@/lib/security/csp';

export async function proxy(request: NextRequest) {
  const nonce = generateNonce();
  const csp = buildCsp({ nonce, isDev: process.env.NODE_ENV === 'development' });

  const forward = () => {
    // Rebuilt after cookie refreshes so downstream rendering sees the new session.
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-nonce', nonce);
    requestHeaders.set('Content-Security-Policy', csp);
    const next = NextResponse.next({ request: { headers: requestHeaders } });
    next.headers.set('Content-Security-Policy', csp);
    return next;
  };

  let response = forward();
  const { pathname, search } = request.nextUrl;

  // Only authenticated areas talk to Supabase here; marketing pages stay fast.
  if (isProtectedPath(pathname)) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll(cookiesToSet, headers) {
            for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
            response = forward();
            for (const { name, value, options } of cookiesToSet) {
              response.cookies.set(name, value, options);
            }
            for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
          },
        },
      },
    );

    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      const signIn = request.nextUrl.clone();
      signIn.pathname = '/sign-in';
      signIn.search = '';
      signIn.searchParams.set('next', `${pathname}${search}`);
      const redirect = NextResponse.redirect(signIn);
      redirect.headers.set('Content-Security-Policy', csp);
      return redirect;
    }
  }

  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|favicon.ico|icon.svg|robots.txt|sitemap.xml).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
