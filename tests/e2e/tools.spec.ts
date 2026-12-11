import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import type { Download, Page, Request } from '@playwright/test';
import { TOOLS } from '../../src/modules/tools/registry';
import { expect, test } from './fixtures';
import { makePdf, makePng, pageWidths } from './files';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/**
 * Records every request the page makes from now on, so a test can prove that no file
 * content left the browser: no request body contains the marker embedded in the test
 * files, and nothing went to another origin.
 */
function watchNetwork(page: Page) {
  const requests: Request[] = [];
  page.on('request', (request) => requests.push(request));
  return {
    assertNoFileData(marker: string) {
      const origin = new URL(page.url()).origin;
      for (const request of requests) {
        const url = new URL(request.url());
        if (url.protocol === 'blob:' || url.protocol === 'data:') continue;
        expect(url.origin, `request to ${url.href}`).toBe(origin);
        const body = request.postDataBuffer();
        if (body)
          expect(
            body.includes(marker),
            `${request.method()} ${url.pathname} carried file data`,
          ).toBe(false);
      }
    },
  };
}

/**
 * While offline, Next.js may still try to prefetch pages for links that scroll into view
 * (sign-up, pricing). Those fail by design; drop only that message.
 */
function dropOfflinePrefetchErrors(consoleErrors: string[]) {
  const kept = consoleErrors.filter((e) => !e.includes('net::ERR_INTERNET_DISCONNECTED'));
  consoleErrors.splice(0, consoleErrors.length, ...kept);
}

async function save(download: Download): Promise<Buffer> {
  const path = await download.path();
  return readFile(path);
}

/** Loads a tool and waits until its code (including Web Workers) has finished downloading. */
async function openTool(page: Page, slug: string) {
  await page.goto(`/tools/${slug}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('Loading tool…')).toHaveCount(0);
  await page.waitForLoadState('networkidle');
}

test.describe('tools catalogue', () => {
  test('lists every tool with a working link', async ({ page }) => {
    await page.goto('/tools');
    for (const tool of TOOLS) {
      await expect(page.getByRole('link', { name: tool.name, exact: true })).toHaveAttribute(
        'href',
        `/tools/${tool.slug}`,
      );
    }
    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);
  });

  test('unknown tools are a 404', async ({ page, consoleErrors }) => {
    const response = await page.goto('/tools/not-a-tool');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'This page doesn’t exist' })).toBeVisible();
    // The browser logs the 404 response itself; that is expected here.
    consoleErrors.splice(0, consoleErrors.length);
  });

  for (const tool of TOOLS) {
    test(`${tool.name} loads, shows its privacy badge and passes axe`, async ({ page }) => {
      await openTool(page, tool.slug);
      await expect(page.getByText(/^Runs on your device/)).toBeVisible();
      const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      expect(results.violations).toEqual([]);
    });
  }
});

test.describe('file tools: work offline, never upload', () => {
  test('merge PDFs in a chosen order', async ({ page, context, consoleErrors }) => {
    const marker = `omnix-marker-${Date.now()}`;
    await openTool(page, 'merge-pdf');
    const network = watchNetwork(page);
    await context.setOffline(true);

    await page.getByLabel(/Choose PDFs/).setInputFiles([
      { name: 'first.pdf', mimeType: 'application/pdf', buffer: await makePdf(2, 100, marker) },
      { name: 'second.pdf', mimeType: 'application/pdf', buffer: await makePdf(1, 500, marker) },
    ]);
    // Put the second file first, using the keyboard-friendly button.
    await page.getByRole('button', { name: 'Move second.pdf up' }).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Merge and download' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('merged.pdf');
    expect(await pageWidths(await save(download))).toEqual([500, 100, 101]);
    await expect(page.getByRole('status')).toContainText('Merged 2 files');

    await context.setOffline(false);
    dropOfflinePrefetchErrors(consoleErrors);
    network.assertNoFileData(marker);
  });

  test('extract and reorder pages', async ({ page, context, consoleErrors }) => {
    const marker = `omnix-marker-${Date.now()}`;
    await openTool(page, 'split-pdf');
    const network = watchNetwork(page);
    await context.setOffline(true);

    await page.getByLabel(/Choose a PDF/).setInputFiles({
      name: 'doc.pdf',
      mimeType: 'application/pdf',
      buffer: await makePdf(5, 100, marker),
    });
    await expect(page.getByText('5 pages')).toBeVisible();
    await page.getByRole('textbox', { name: 'Pages' }).fill('4-5, 1');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Extract and download' }).click(),
    ]);
    expect(await pageWidths(await save(download))).toEqual([103, 104, 100]);

    await page.getByRole('textbox', { name: 'Pages' }).fill('9');
    await page.getByRole('button', { name: 'Extract and download' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText(
      'goes past the last page (5)',
    );

    await context.setOffline(false);
    dropOfflinePrefetchErrors(consoleErrors);
    network.assertNoFileData(marker);
  });

  test('convert and resize an image', async ({ page, context, consoleErrors }) => {
    const marker = `omnix-marker-${Date.now()}`;
    await openTool(page, 'image-converter');
    const network = watchNetwork(page);
    await context.setOffline(true);

    await page.getByLabel(/Choose an image/).setInputFiles({
      name: 'photo.png',
      mimeType: 'image/png',
      buffer: makePng(400, 200, marker),
    });
    await page.getByLabel('Convert to').selectOption('jpeg');
    await page.getByLabel('Max width (px)').fill('100');
    await page.getByRole('button', { name: 'Convert' }).click();
    await expect(page.getByText(/100×50/)).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download photo.jpg' }).click(),
    ]);
    const bytes = await save(download);
    expect(bytes.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff])); // JPEG signature
    expect(bytes.includes(marker)).toBe(false); // metadata is stripped

    await context.setOffline(false);
    dropOfflinePrefetchErrors(consoleErrors);
    network.assertNoFileData(marker);
  });

  test('invoice generator downloads a PDF without sending the form', async ({
    page,
    context,
    consoleErrors,
  }) => {
    const marker = `Client-${Date.now()}`;
    await openTool(page, 'invoice-generator');
    const network = watchNetwork(page);
    await context.setOffline(true);

    await page
      .getByRole('group', { name: 'From' })
      .getByLabel('Name or business')
      .fill('Studio Ada');
    await page.getByRole('group', { name: 'Bill to' }).getByLabel('Name or business').fill(marker);
    await page.getByLabel('Item 1 description').fill('Design work');
    await page.getByLabel('Qty').fill('3');
    await page.getByLabel('Price (USD)').fill('120');
    await page.getByLabel('Tax rate (%)').fill('10');
    await expect(page.getByText('$396.00')).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download PDF' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('invoice-INV-001.pdf');
    expect((await save(download)).subarray(0, 5).toString()).toBe('%PDF-');

    await context.setOffline(false);
    dropOfflinePrefetchErrors(consoleErrors);
    network.assertNoFileData(marker);
  });
});

test.describe('everyday tools', () => {
  test('QR code previews and downloads', async ({ page }) => {
    await openTool(page, 'qr-code');
    await expect(page.getByText('Enter a full link starting with https://')).toBeVisible();
    await page.getByRole('textbox', { name: 'Link' }).fill('https://omnix.app/hello');
    await expect(page.getByRole('img', { name: /QR code preview/ })).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'PNG' }).click(),
    ]);
    expect((await save(download)).subarray(1, 4).toString()).toBe('PNG');

    await page.getByText('Wi-Fi', { exact: true }).click();
    await page.getByLabel('Network name (SSID)').fill('Home');
    await expect(page.getByText('Enter the network password.')).toBeVisible();
  });

  test('password generator makes a new password', async ({ page }) => {
    await openTool(page, 'password-generator');
    const output = page.getByLabel('Generated password');
    const first = await output.textContent();
    expect(first).toHaveLength(20);
    await page.getByRole('button', { name: 'New password' }).click();
    await expect(output).not.toHaveText(first ?? '');
  });

  test('contrast checker reports WCAG results', async ({ page }) => {
    await openTool(page, 'contrast-checker');
    await page.getByLabel('Text colour', { exact: true }).fill('#767676');
    await expect(page.getByText('4.54:1')).toBeVisible();
    await page.getByLabel('Text colour', { exact: true }).fill('#777777');
    await expect(page.getByText('4.47:1')).toBeVisible();
  });
});
