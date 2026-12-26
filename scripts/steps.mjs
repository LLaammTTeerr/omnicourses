import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NPM_CLI = process.env.npm_execpath;
const MS_PER_SECOND = 1000;
const WORKSPACES = ['src/backend', 'src/frontend'];

export function npmRun(script, workspace) {
  const args = ['run', script, ...(workspace ? ['-w', workspace] : [])];
  const name = args.slice(1).join(' ');
  return NPM_CLI ? { name, command: process.execPath, args: [NPM_CLI, ...args] } : { name, command: 'npm', args, shell: true };
}

export const inEachWorkspace = (script) => WORKSPACES.map((workspace) => npmRun(script, workspace));

export function runAlone({ command, args, shell = false }) {
  return spawnSync(command, args, { cwd: ROOT, stdio: 'inherit', shell }).status === 0;
}

async function runQuietly({ name, command, args, shell = false }) {
  const started = performance.now();
  const output = [];
  const child = spawn(command, args, { cwd: ROOT, shell });
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => output.push(chunk));
  const [code] = await once(child, 'close');
  console.log(`${code === 0 ? 'ok    ' : 'FAILED'} ${name} (${((performance.now() - started) / MS_PER_SECOND).toFixed(1)} s)`);
  return { name, ok: code === 0, output: Buffer.concat(output).toString() };
}

export async function runTogether(steps) {
  const failed = (await Promise.all(steps.map(runQuietly))).filter((result) => !result.ok);
  for (const { name, output } of failed) console.error(`\n=== ${name} ===\n${output}`);
  return failed.length === 0;
}
