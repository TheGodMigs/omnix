import type { Metadata } from 'next';
import { publicToolHref, ToolCatalogue, TOOLS } from '@/modules/tools';

export const metadata: Metadata = {
  title: 'Tools',
  description:
    'Free PDF, image, text and developer tools that run entirely in your browser. Files never leave your device.',
};

export default function ToolsPage() {
  return (
    <div className="container-page flex flex-col gap-10 py-14">
      <header className="flex max-w-[65ch] flex-col gap-3">
        <p className="label">Tools · {TOOLS.length}</p>
        <h1 className="text-4xl font-semibold tracking-tight">
          Everyday tools that run on your device
        </h1>
        <p className="text-fg-muted">
          Every tool here works in your browser. Files you choose are processed on your device and
          are never uploaded. Free to use without an account; sign in to favorite tools and keep a
          history.
        </p>
      </header>
      <ToolCatalogue hrefFor={publicToolHref} />
    </div>
  );
}
