import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

process.env.TZ ||= 'Asia/Ho_Chi_Minh';

const HUNG_AFTER_MS = 60_000;

export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    environment: 'node',
    testTimeout: HUNG_AFTER_MS,
    hookTimeout: HUNG_AFTER_MS,
  },
});
