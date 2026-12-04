import { test as base } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { FRONTEND_RAW_COVERAGE_DIR } from './environment.mjs';

export { expect } from '@playwright/test';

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

export const test = base.extend<{ frontendCoverage: void }>({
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
