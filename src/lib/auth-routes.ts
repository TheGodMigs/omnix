/** Paths that require a signed-in user. */
export function isProtectedPath(pathname: string): boolean {
  return pathname === '/app' || pathname.startsWith('/app/') || pathname === '/reset-password';
}
