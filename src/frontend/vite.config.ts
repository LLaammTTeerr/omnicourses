import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vue from '@vitejs/plugin-vue';
import type { Plugin } from 'vite';
import istanbul from 'vite-plugin-istanbul';
import { configDefaults, defineConfig } from 'vitest/config';
import { SCREEN_STUCK_AFTER_MS, SPEC_HUNG_AFTER_MS } from './src/testing/time-limits.js';
import { TIME_ZONE_FAR_FROM_VIETNAM } from './src/testing/time-zone.js';

const SYSTEM_COVERAGE = process.env.SYSTEM_COVERAGE === 'true';
const NOT_APP_CODE = ['src/**/*.spec.ts', 'src/**/testing/**', 'src/env.d.ts'];
export const THIRD_PARTY_LICENSES = 'third-party-licenses.txt';
const NODE_MODULES = '/node_modules/';
const FONT_FILE = /\.woff2$/;

export function packageOf(file: string): { name: string; dir: string } | null {
  const path = file.replaceAll('\\', '/');
  const at = path.lastIndexOf(NODE_MODULES);
  if (at < 0) return null;
  const [first, second] = path.slice(at + NODE_MODULES.length).split('/');
  const name = first!.startsWith('@') ? `${first}/${second}` : first!;
  return { name, dir: `${path.slice(0, at)}${NODE_MODULES}${name}` };
}

function licenceSection(packageDir: string): string {
  const { name, version, license } = JSON.parse(readFileSync(`${packageDir}/package.json`, 'utf8'));
  return `\n## ${name} - ${version} (${license})\n\n${readFileSync(`${packageDir}/LICENSE`, 'utf8').trim()}\n`;
}

function assetLicences(): Plugin {
  return {
    name: 'omnicourse:asset-licences',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const notice = bundle[THIRD_PARTY_LICENSES];
        if (notice?.type !== 'asset') return;
        const packageDirs = Object.values(bundle)
          .flatMap((file) => (file.type === 'asset' ? file.originalFileNames.map((name) => packageOf(resolve(this.environment.config.root, name))?.dir) : []))
          .filter((dir) => dir !== undefined);
        notice.source = String(notice.source) + [...new Set(packageDirs)].sort().map(licenceSection).join('');
      },
    },
  };
}

export default defineConfig({
  plugins: [
    vue(),
    assetLicences(),
    ...(SYSTEM_COVERAGE ? [istanbul({ include: 'src/**', exclude: NOT_APP_CODE, extension: ['.ts', '.vue'], requireEnv: false, forceBuildInstrument: true })] : []),
  ],
  server: { port: 5173 },
  build: {
    sourcemap: SYSTEM_COVERAGE,
    license: { fileName: THIRD_PARTY_LICENSES },
    assetsInlineLimit: (file) => (FONT_FILE.test(file) ? false : undefined),
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/testing/setup.ts'],
    include: ['src/**/*.spec.ts', 'system/**/*.spec.ts', '../../docs/analysis-and-design/ui-prototypes/*.spec.ts'],
    exclude: [...configDefaults.exclude, 'src/**/*.browser.spec.ts'],
    env: { TZ: TIME_ZONE_FAR_FROM_VIETNAM },
    testTimeout: SPEC_HUNG_AFTER_MS,
    hookTimeout: SPEC_HUNG_AFTER_MS,
    expect: { poll: { timeout: SCREEN_STUCK_AFTER_MS } },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,vue}'],
      exclude: NOT_APP_CODE,
      reporter: ['text-summary', 'html', 'json-summary'],
    },
  },
});
