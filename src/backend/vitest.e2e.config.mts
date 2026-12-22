import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vitest.base.config.mjs';

export default mergeConfig(
  base,
  defineConfig({
    test: {
      include: ['test/**/*.e2e-spec.ts'],
      globalSetup: ['test/support/migrated-template.ts'],
      setupFiles: ['test/support/setup.mts'],
      maxWorkers: '50%',
    },
  }),
);
