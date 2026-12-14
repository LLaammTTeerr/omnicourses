import vue from '@vitejs/plugin-vue';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import type { BrowserCommand } from 'vitest/node';
import { TIME_ZONE_FAR_FROM_VIETNAM } from './src/testing/time-zone.js';

const emulateForcedColours: BrowserCommand<[forced: boolean]> = ({ page }, forced) => page.emulateMedia({ forcedColors: forced ? 'active' : 'none' });

export default defineConfig({
  plugins: [vue()],
  test: {
    include: ['src/**/*.browser.spec.ts'],
    attachmentsDir: './test-artifacts/browser',
    browser: {
      enabled: true,
      provider: playwright({ contextOptions: { timezoneId: TIME_ZONE_FAR_FROM_VIETNAM } }),
      headless: true,
      instances: [{ browser: 'chromium' }],
      commands: { emulateForcedColours },
    },
  },
});
