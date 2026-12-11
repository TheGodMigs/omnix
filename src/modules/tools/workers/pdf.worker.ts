import { zipSync } from 'fflate';
import { extractPages, mergePdfs, pageCount, splitEveryPage } from '../engines/pdf';
import { serveWorker } from './client';

serveWorker({
  count: async ({ file }: { file: ArrayBuffer }) => pageCount(file),
  merge: async ({ files }: { files: ArrayBuffer[] }) => mergePdfs(files),
  extract: async ({ file, ranges }: { file: ArrayBuffer; ranges: string }) =>
    extractPages(file, ranges),
  splitAll: async ({ file, baseName }: { file: ArrayBuffer; baseName: string }) => {
    const pages = await splitEveryPage(file);
    const width = String(pages.length).length;
    const entries = Object.fromEntries(
      pages.map((bytes, i) => [
        `${baseName}-page-${String(i + 1).padStart(width, '0')}.pdf`,
        bytes,
      ]),
    );
    return zipSync(entries, { level: 0 }); // PDFs are already compressed
  },
});
