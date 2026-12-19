import { expect, test as base, type BrowserContext } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { FRONTEND_RAW_COVERAGE_DIR } from './environment.mjs';

export { expect };

const SAVE_COVERAGE_BINDING = 'saveSystemCoverage';

declare global {
  interface Window {
    __coverage__?: unknown;
    saveSystemCoverage?: (coverage: unknown) => void;
  }
}

function saveCoverage(coverage: unknown): void {
  if (!coverage) return;
  writeFileSync(path.join(FRONTEND_RAW_COVERAGE_DIR, `${randomUUID()}.json`), JSON.stringify(coverage));
}

export function uncaughtErrorsIn(context: BrowserContext): () => string[] {
  const errors: string[] = [];
  context.on('weberror', (webError) => errors.push(`${webError.error().name}: ${webError.error().message}`));
  return () => errors;
}

export const test = base.extend<{ uncaughtPageErrors: void; frontendCoverage: void }>({
  uncaughtPageErrors: [
    async ({ context }, use) => {
      const errors = uncaughtErrorsIn(context);
      await use();
      expect(errors(), 'errors a page threw that nothing caught').toEqual([]);
    },
    { auto: true },
  ],
  frontendCoverage: [
    async ({ page }, use) => {
      await page.exposeFunction(SAVE_COVERAGE_BINDING, saveCoverage);
      await page.addInitScript(() => addEventListener('beforeunload', () => window.saveSystemCoverage?.(window.__coverage__)));
      await use();
      if (page.isClosed()) return;
      await page.waitForLoadState('networkidle');
      saveCoverage(await page.evaluate(() => window.__coverage__ ?? null));
    },
    { auto: true },
  ],
});
