// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { build, type Rollup } from 'vite';
import { expect, it } from 'vitest';
import { THIRD_PARTY_LICENSES } from '../vite.config.js';

const FRONTEND_ROOT = fileURLToPath(new URL('..', import.meta.url));
const NODE_MODULES = '/node_modules/';
const BUILD_TIMEOUT_MS = 60_000;

function packageOf(moduleId: string): string | null {
  const at = moduleId.lastIndexOf(NODE_MODULES);
  if (at < 0) return null;
  const [first, second] = moduleId.slice(at + NODE_MODULES.length).split('/');
  return first!.startsWith('@') ? `${first}/${second}` : first!;
}

async function productionBuild(): Promise<Rollup.RollupOutput['output'][number][]> {
  const result = await build({ root: FRONTEND_ROOT, configFile: `${FRONTEND_ROOT}vite.config.ts`, logLevel: 'silent', build: { write: false } });
  return (Array.isArray(result) ? result : [result]).flatMap((built) => ('output' in built ? built.output : []));
}

const bundledPackages = (output: Rollup.RollupOutput['output'][number][]): Set<string> =>
  new Set(
    output
      .flatMap((file) => (file.type === 'chunk' ? Object.entries(file.modules).filter(([, module]) => module.renderedLength > 0).map(([id]) => packageOf(id)) : []))
      .filter((name): name is string => name !== null),
  );

it('ships the licence of every library the production build bundles', async () => {
  const output = await productionBuild();
  const bundled = bundledPackages(output);
  const licences = output.find((file) => file.fileName === THIRD_PARTY_LICENSES);

  expect([...bundled]).toEqual(expect.arrayContaining(['vue-router', 'pinia', '@vue/runtime-core']));
  expect(licences?.type).toBe('asset');
  const text = String((licences as Rollup.OutputAsset).source);
  for (const name of bundled) expect(text).toContain(`## ${name} - `);
}, BUILD_TIMEOUT_MS);
