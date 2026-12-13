import vue from '@vitejs/plugin-vue';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import { TIME_ZONE_FAR_FROM_VIETNAM } from './src/testing/time-zone.js';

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
    },
  },
});
