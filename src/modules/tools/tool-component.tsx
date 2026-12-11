'use client';

import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';
import type { ToolSlug } from './registry';

const loading = () => <p className="text-sm text-fg-muted">Loading tool…</p>;

/** Each tool's UI is code-split; only the open tool's code is downloaded. */
const COMPONENTS: Record<ToolSlug, ComponentType> = {
  'merge-pdf': dynamic(() => import('./tools/merge-pdf'), { loading }),
  'split-pdf': dynamic(() => import('./tools/split-pdf'), { loading }),
  'image-converter': dynamic(() => import('./tools/image-converter'), { loading }),
  'invoice-generator': dynamic(() => import('./tools/invoice-generator'), { loading }),
  'qr-code': dynamic(() => import('./tools/qr-code'), { loading }),
  // Client-only: the password is generated in the browser, never rendered on the server.
  'password-generator': dynamic(() => import('./tools/password-generator'), {
    loading,
    ssr: false,
  }),
  'word-counter': dynamic(() => import('./tools/word-counter'), { loading }),
  'json-formatter': dynamic(() => import('./tools/json-formatter'), { loading }),
  'contrast-checker': dynamic(() => import('./tools/contrast-checker'), { loading }),
  'case-converter': dynamic(() => import('./tools/case-converter'), { loading }),
  'unit-converter': dynamic(() => import('./tools/unit-converter'), { loading }),
};

export function ToolComponent({ slug }: { slug: ToolSlug }) {
  const Component = COMPONENTS[slug];
  return <Component />;
}
