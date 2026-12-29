// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build, type Rollup } from 'vite';
import { beforeAll, expect, it } from 'vitest';
import { packageOf, THIRD_PARTY_LICENSES } from '../vite.config.js';

type OutputFile = Rollup.RollupOutput['output'][number];

const FRONTEND_ROOT = fileURLToPath(new URL('..', import.meta.url));
const NGINX_SITE = fileURLToPath(new URL('../../../deploy/server/nginx-site.conf', import.meta.url));
const BUILD_TIMEOUT_MS = 60_000;
const GOOGLE_FONTS_HOSTS = /fonts\.googleapis\.com|fonts\.gstatic\.com/;
const FONT_FACE_URL = /@font-face\{[^}]*?src:url\(([^)]+)\)/g;
const SAME_ORIGIN_FONT = /^\/assets\/[\w.-]+\.woff2$/;
const FONT_SRC = /font-src ([^;]+);/;
const INLINE_SCRIPT = /<script(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi;

let output: OutputFile[];

beforeAll(async () => {
  const result = await build({ root: FRONTEND_ROOT, configFile: `${FRONTEND_ROOT}vite.config.ts`, logLevel: 'silent', build: { write: false } });
  output = (Array.isArray(result) ? result : [result]).flatMap((built) => ('output' in built ? built.output : []));
}, BUILD_TIMEOUT_MS);

const bundledPackages = (): Set<string> =>
  new Set(
    output
      .flatMap((file) =>
        file.type === 'chunk'
          ? Object.entries(file.modules).filter(([, module]) => module.renderedLength > 0).map(([id]) => packageOf(id)?.name)
          : file.originalFileNames.map((name) => packageOf(name)?.name),
      )
      .filter((name) => name !== undefined),
  );

const textOf = (file: OutputFile): string => (file.type === 'chunk' ? file.code : String(file.source));

const inlineScriptsOf = (html: string): string[] => [...html.matchAll(INLINE_SCRIPT)].map((match) => match[1]!);

const textFiles = (): OutputFile[] => output.filter((file) => file.type === 'chunk' || typeof file.source === 'string');

it.each([
  ['/home/zz/app/node_modules/@fontsource/be-vietnam-pro/files/a.woff2', { name: '@fontsource/be-vietnam-pro', dir: '/home/zz/app/node_modules/@fontsource/be-vietnam-pro' }],
  ['E:\\zz\\app\\node_modules\\@fontsource\\be-vietnam-pro\\files\\a.woff2', { name: '@fontsource/be-vietnam-pro', dir: 'E:/zz/app/node_modules/@fontsource/be-vietnam-pro' }],
  ['E:\\zz\\app\\node_modules\\pinia\\dist\\pinia.mjs', { name: 'pinia', dir: 'E:/zz/app/node_modules/pinia' }],
  ['E:\\zz\\app\\src\\fonts.css', null],
])('finds the package of %s, with POSIX or Windows separators', (file, expected) => {
  expect(packageOf(file)).toEqual(expected);
});

it('ships the licence of every library and font the production build bundles', () => {
  const bundled = bundledPackages();
  const licences = output.find((file) => file.fileName === THIRD_PARTY_LICENSES);

  expect([...bundled]).toEqual(expect.arrayContaining(['vue-router', 'pinia', '@vue/runtime-core', '@fontsource/be-vietnam-pro', '@fontsource/jetbrains-mono']));
  expect(licences?.type).toBe('asset');
  const text = textOf(licences!);
  for (const name of bundled) expect(text).toContain(`## ${name} - `);
});

it('never sends a visitor to Google Fonts', () => {
  const files = textFiles();

  expect(files.map((file) => file.fileName)).toContain('index.html');
  expect(files.filter((file) => GOOGLE_FONTS_HOSTS.test(textOf(file))).map((file) => file.fileName)).toEqual([]);
});

it('ships the inline script of index.html unchanged, so the hash that lint compares with nginx still allows it', () => {
  const source = inlineScriptsOf(readFileSync(`${FRONTEND_ROOT}index.html`, 'utf8'));
  const page = output.find((file) => file.fileName === 'index.html');

  expect(source).toHaveLength(1);
  expect(inlineScriptsOf(textOf(page!))).toEqual(source);
});

it('serves every web font from its own origin', () => {
  const fontUrls = textFiles()
    .filter((file) => file.fileName.endsWith('.css'))
    .flatMap((file) => [...textOf(file).matchAll(FONT_FACE_URL)].map((match) => match[1]!));

  expect(fontUrls.length).toBeGreaterThan(0);
  expect(fontUrls.filter((url) => !SAME_ORIGIN_FONT.test(url))).toEqual([]);
  expect(readFileSync(NGINX_SITE, 'utf8').match(FONT_SRC)?.[1]).toBe("'self'");
});
