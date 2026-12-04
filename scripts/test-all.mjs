#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { summaryLine } from './coverage-summary.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NPM_CLI = process.env.npm_execpath;

const STEPS = [
  { name: 'Unit tests with coverage, backend', args: ['run', 'test', '-w', 'src/backend'] },
  { name: 'Unit tests with coverage, frontend', args: ['run', 'test', '-w', 'src/frontend'] },
  { name: 'Backend build for the system tests', args: ['run', 'build', '-w', 'src/backend'] },
  { name: 'System tests (Playwright)', args: ['run', 'test:system', '-w', 'src/frontend'] },
  { name: 'System coverage reports', args: ['run', 'coverage:system', '-w', 'src/frontend'] },
];

const REPORTS = [
  { name: 'Unit, backend', dir: 'src/backend/coverage' },
  { name: 'Unit, frontend', dir: 'src/frontend/coverage' },
  { name: 'System, backend', dir: 'coverage/system/backend' },
  { name: 'System, frontend', dir: 'coverage/system/frontend' },
];

function runStep({ name, args }) {
  console.log(`\n=== ${name} ===`);
  const [command, prefix] = NPM_CLI ? [process.execPath, [NPM_CLI]] : ['npm', []];
  const { status } = spawnSync(command, [...prefix, ...args], { cwd: ROOT, stdio: 'inherit', shell: !NPM_CLI });
  return { name, ok: status === 0 };
}

const results = STEPS.map(runStep);
console.log('\n=== Coverage reports ===');
for (const report of REPORTS) console.log(summaryLine(report, ROOT));
console.log('Playwright report -> src/frontend/test-artifacts/system/report/index.html');
const failed = results.filter((result) => !result.ok);
for (const { name } of failed) console.error(`FAILED: ${name}`);
process.exit(failed.length ? 1 : 0);
