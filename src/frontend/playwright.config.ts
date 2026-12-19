import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';
import { API_URL, FRONTEND_BUILD_DIR, FRONTEND_PORT, FRONTEND_URL, SYSTEM_ARTIFACTS_DIR } from './system/environment.mjs';

const BOOT_TIMEOUT_MS = 180_000;
const SHUTDOWN_TIMEOUT_MS = 15_000;
const SCENARIO_TIMEOUT_MS = 30_000;
const WEBKIT_SLOWDOWN = 3;
const WORKERS = 2;
const BUILD_DIR_ARGUMENT = JSON.stringify(FRONTEND_BUILD_DIR);

export default defineConfig({
  testDir: './system',
  testMatch: '**/*.scenario.ts',
  outputDir: path.join(SYSTEM_ARTIFACTS_DIR, 'results'),
  globalSetup: './system/global-setup.ts',
  globalTeardown: './system/global-teardown.ts',
  workers: WORKERS,
  timeout: SCENARIO_TIMEOUT_MS,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { outputFolder: path.join(SYSTEM_ARTIFACTS_DIR, 'report'), open: 'never' }]],
  use: {
    baseURL: FRONTEND_URL,
    testIdAttribute: 'data-test',
    trace: 'retain-on-failure',
    storageState: { cookies: [], origins: [{ origin: FRONTEND_URL, localStorage: [{ name: 'omnicourse.lang', value: 'en' }] }] },
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, timeout: SCENARIO_TIMEOUT_MS * WEBKIT_SLOWDOWN },
    { name: 'phone-chromium', use: { ...devices['Pixel 7'] } },
    { name: 'phone-webkit', use: { ...devices['iPhone 15'] }, timeout: SCENARIO_TIMEOUT_MS * WEBKIT_SLOWDOWN },
  ],
  webServer: [
    {
      name: 'backend',
      command: 'node system/backend-server.mjs',
      url: `${API_URL}/health`,
      reuseExistingServer: false,
      timeout: BOOT_TIMEOUT_MS,
      gracefulShutdown: { signal: 'SIGTERM', timeout: SHUTDOWN_TIMEOUT_MS },
      stdout: 'pipe',
    },
    {
      name: 'frontend',
      command: `vite build --outDir ${BUILD_DIR_ARGUMENT} --emptyOutDir && vite preview --outDir ${BUILD_DIR_ARGUMENT} --port ${FRONTEND_PORT} --strictPort`,
      url: FRONTEND_URL,
      env: { SYSTEM_COVERAGE: 'true', VITE_API_URL: API_URL },
      reuseExistingServer: false,
      timeout: BOOT_TIMEOUT_MS,
    },
  ],
});
