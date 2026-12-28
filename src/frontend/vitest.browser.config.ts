import vue from '@vitejs/plugin-vue';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import type { BrowserCommand } from 'vitest/node';
import { SCREEN_STUCK_AFTER_MS, SPEC_HUNG_AFTER_MS } from './src/testing/time-limits.js';
import { TIME_ZONE_FAR_FROM_VIETNAM } from './src/testing/time-zone.js';

const emulateForcedColours: BrowserCommand<[forced: boolean]> = ({ page }, forced) => page.emulateMedia({ forcedColors: forced ? 'active' : 'none' });
const emulatePrintMedia: BrowserCommand<[printing: boolean]> = ({ page }, printing) => page.emulateMedia({ media: printing ? 'print' : null });

export default defineConfig({
  plugins: [vue()],
  test: {
    testTimeout: SPEC_HUNG_AFTER_MS,
    expect: { poll: { timeout: SCREEN_STUCK_AFTER_MS } },
    setupFiles: ['./src/testing/setup.ts'],
    include: ['src/**/*.browser.spec.ts'],
    attachmentsDir: './test-artifacts/browser',
    browser: {
      enabled: true,
      provider: playwright({ contextOptions: { timezoneId: TIME_ZONE_FAR_FROM_VIETNAM } }),
      headless: true,
      instances: [{ browser: 'chromium' }, { browser: 'firefox' }, { browser: 'webkit' }],
      commands: { emulateForcedColours, emulatePrintMedia },
    },
  },
});
