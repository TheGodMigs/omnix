import type { MetadataRoute } from 'next';
import { publicEnv } from '@/lib/env';
import { TOOLS } from '@/modules/tools';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = publicEnv.NEXT_PUBLIC_SITE_URL;
  return [
    { url: `${base}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${base}/pricing`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/tools`, changeFrequency: 'weekly', priority: 0.9 },
    ...TOOLS.map((tool) => ({
      url: `${base}/tools/${tool.slug}`,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
  ];
}
