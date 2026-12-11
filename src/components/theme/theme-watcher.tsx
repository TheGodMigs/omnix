'use client';

import { useEffect } from 'react';
import { subscribe } from './theme-store';

/** Keeps data-theme in sync with OS changes and other tabs on every page. */
export function ThemeWatcher() {
  useEffect(() => subscribe(() => {}), []);
  return null;
}
