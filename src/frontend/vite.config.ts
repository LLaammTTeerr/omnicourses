import vue from '@vitejs/plugin-vue';
import istanbul from 'vite-plugin-istanbul';
import { configDefaults, defineConfig } from 'vitest/config';
import { TIME_ZONE_FAR_FROM_VIETNAM } from './src/testing/time-zone.js';

const SYSTEM_COVERAGE = process.env.SYSTEM_COVERAGE === 'true';
const NOT_APP_CODE = ['src/**/*.spec.ts', 'src/**/testing/**', 'src/env.d.ts'];
const HUNG_AFTER_MS = 60_000;
export const THIRD_PARTY_LICENSES = 'third-party-licenses.txt';

export default defineConfig({
  plugins: [
    vue(),
    ...(SYSTEM_COVERAGE ? [istanbul({ include: 'src/**', exclude: NOT_APP_CODE, extension: ['.ts', '.vue'], requireEnv: false, forceBuildInstrument: true })] : []),
  ],
  server: { port: 5173 },
  build: { sourcemap: SYSTEM_COVERAGE, license: { fileName: THIRD_PARTY_LICENSES } },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.spec.ts', 'system/**/*.spec.ts', '../../docs/analysis-and-design/ui-prototypes/*.spec.ts'],
    exclude: [...configDefaults.exclude, 'src/**/*.browser.spec.ts'],
    env: { TZ: TIME_ZONE_FAR_FROM_VIETNAM },
    testTimeout: HUNG_AFTER_MS,
    hookTimeout: HUNG_AFTER_MS,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,vue}'],
      exclude: NOT_APP_CODE,
      reporter: ['text-summary', 'html', 'json-summary'],
    },
  },
});
