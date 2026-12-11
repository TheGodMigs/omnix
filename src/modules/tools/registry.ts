import type { PlanId } from '@/modules/billing';
import type { Route } from 'next';

/**
 * Tool catalogue metadata. Pure data: safe to import on the server (catalogue, search,
 * sitemap) and the client. Tool UIs are mapped separately in tool-components.tsx.
 */
export const TOOL_CATEGORIES = {
  documents: 'Documents',
  images: 'Images',
  business: 'Business',
  text: 'Text',
  developer: 'Developer',
  security: 'Security',
  everyday: 'Everyday',
} as const;

export type ToolCategory = keyof typeof TOOL_CATEGORIES;

export type ToolDefinition = {
  slug: string;
  name: string;
  /** One sentence, shown in the catalogue and page header. */
  description: string;
  category: ToolCategory;
  keywords: readonly string[];
  /** Where processing happens. Every Phase 1 tool is local. */
  processing: 'local';
  minPlan: PlanId;
  /** Whether the tool reads files the person picks (used for privacy copy and tests). */
  handlesFiles: boolean;
};

export const TOOLS = [
  {
    slug: 'merge-pdf',
    name: 'Merge PDFs',
    description: 'Combine several PDF files into one, in the order you choose.',
    category: 'documents',
    keywords: ['pdf', 'combine', 'join', 'reorder'],
    processing: 'local',
    minPlan: 'free',
    handlesFiles: true,
  },
  {
    slug: 'split-pdf',
    name: 'Split PDF',
    description: 'Extract page ranges from a PDF, or split it into single pages.',
    category: 'documents',
    keywords: ['pdf', 'extract', 'pages', 'separate'],
    processing: 'local',
    minPlan: 'free',
    handlesFiles: true,
  },
  {
    slug: 'image-converter',
    name: 'Image compressor & converter',
    description: 'Resize, compress and convert images to JPEG, PNG or WebP.',
    category: 'images',
    keywords: ['image', 'photo', 'compress', 'resize', 'convert', 'jpeg', 'png', 'webp'],
    processing: 'local',
    minPlan: 'free',
    handlesFiles: true,
  },
  {
    slug: 'invoice-generator',
    name: 'Invoice generator',
    description: 'Fill in an invoice and download it as a PDF.',
    category: 'business',
    keywords: ['invoice', 'bill', 'billing', 'pdf', 'freelance'],
    processing: 'local',
    minPlan: 'free',
    handlesFiles: false,
  },
  {
    slug: 'qr-code',
    name: 'QR code generator',
    description: 'Create QR codes for links, text, Wi-Fi networks and contact cards.',
    category: 'everyday',
    keywords: ['qr', 'code', 'link', 'wifi', 'vcard', 'contact'],
    processing: 'local',
    minPlan: 'free',
    handlesFiles: false,
  },
  {
    slug: 'password-generator',
    name: 'Password generator',
    description:
      'Generate strong random passwords with your browser’s secure random number generator.',
    category: 'security',
    keywords: ['password', 'random', 'secure', 'generator'],
    processing: 'local',
    minPlan: 'free',
    handlesFiles: false,
  },
  {
    slug: 'word-counter',
    name: 'Word counter',
    description: 'Count words, characters, sentences and estimate reading time.',
    category: 'text',
    keywords: ['words', 'characters', 'count', 'reading time', 'length'],
    processing: 'local',
    minPlan: 'free',
    handlesFiles: false,
  },
  {
    slug: 'json-formatter',
    name: 'JSON formatter',
    description: 'Validate, format and minify JSON, with the exact location of any error.',
    category: 'developer',
    keywords: ['json', 'format', 'pretty', 'validate', 'minify', 'lint'],
    processing: 'local',
    minPlan: 'free',
    handlesFiles: false,
  },
  {
    slug: 'contrast-checker',
    name: 'Colour contrast checker',
    description: 'Check text and background colours against WCAG contrast requirements.',
    category: 'developer',
    keywords: ['color', 'colour', 'contrast', 'wcag', 'accessibility', 'a11y'],
    processing: 'local',
    minPlan: 'free',
    handlesFiles: false,
  },
  {
    slug: 'case-converter',
    name: 'Case & slug converter',
    description:
      'Convert text between sentence, title, camel, snake and kebab case, or make URL slugs.',
    category: 'text',
    keywords: ['case', 'uppercase', 'lowercase', 'title', 'camel', 'snake', 'kebab', 'slug'],
    processing: 'local',
    minPlan: 'free',
    handlesFiles: false,
  },
  {
    slug: 'unit-converter',
    name: 'Unit converter',
    description: 'Convert length, weight, temperature, data size and time.',
    category: 'everyday',
    keywords: ['convert', 'units', 'length', 'weight', 'temperature', 'bytes', 'time'],
    processing: 'local',
    minPlan: 'free',
    handlesFiles: false,
  },
] as const satisfies readonly ToolDefinition[];

export type ToolSlug = (typeof TOOLS)[number]['slug'];

const bySlug = new Map<string, ToolDefinition>(TOOLS.map((tool) => [tool.slug, tool]));

export function getTool(slug: string): ToolDefinition | undefined {
  return bySlug.get(slug);
}

export function isToolSlug(value: unknown): value is ToolSlug {
  return typeof value === 'string' && bySlug.has(value);
}

export function toolsByCategory(): Array<{
  category: ToolCategory;
  label: string;
  tools: ToolDefinition[];
}> {
  return (Object.keys(TOOL_CATEGORIES) as ToolCategory[])
    .map((category) => ({
      category,
      label: TOOL_CATEGORIES[category],
      tools: TOOLS.filter((tool) => tool.category === category),
    }))
    .filter((group) => group.tools.length > 0);
}

/** Links to a tool. Slugs come from the registry, so these routes always exist. */
export const publicToolHref = (tool: Pick<ToolDefinition, 'slug'>) =>
  `/tools/${tool.slug}` as Route;
export const appToolHref = (tool: Pick<ToolDefinition, 'slug'>) =>
  `/app/tools/${tool.slug}` as Route;
