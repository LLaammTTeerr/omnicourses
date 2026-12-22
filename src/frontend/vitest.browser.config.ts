import vue from '@vitejs/plugin-vue';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import type { BrowserCommand } from 'vitest/node';
import { TIME_ZONE_FAR_FROM_VIETNAM } from './src/testing/time-zone.js';

const SPEC_TIMEOUT_MS = 15_000;
const WEBKIT_SLOWDOWN = 3;

const emulateForcedColours: BrowserCommand<[forced: boolean]> = ({ page }, forced) => page.emulateMedia({ forcedColors: forced ? 'active' : 'none' });
const emulatePrintMedia: BrowserCommand<[printing: boolean]> = ({ page }, printing) => page.emulateMedia({ media: printing ? 'print' : null });

export default defineConfig({
  plugins: [vue()],
  test: {
    testTimeout: SPEC_TIMEOUT_MS,
    setupFiles: ['./src/testing/setup.ts'],
    include: ['src/**/*.browser.spec.ts'],
    attachmentsDir: './test-artifacts/browser',
    browser: {
      enabled: true,
      provider: playwright({ contextOptions: { timezoneId: TIME_ZONE_FAR_FROM_VIETNAM } }),
      headless: true,
      instances: [{ browser: 'chromium' }, { browser: 'firefox' }, { browser: 'webkit', testTimeout: SPEC_TIMEOUT_MS * WEBKIT_SLOWDOWN }],
      commands: { emulateForcedColours, emulatePrintMedia },
    },
  },
});
