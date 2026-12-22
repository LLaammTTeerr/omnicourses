#!/usr/bin/env node
import { summaryLine } from './coverage-summary.mjs';
import { npmRun, ROOT, runAlone } from './steps.mjs';

const STEPS = [
  { name: 'Unit tests with coverage, backend', step: npmRun('test', 'src/backend') },
  { name: 'Unit tests with coverage, frontend', step: npmRun('test', 'src/frontend') },
  { name: 'Backend build for the system tests', step: npmRun('build', 'src/backend') },
  { name: 'System tests (Playwright)', step: npmRun('test:system', 'src/frontend') },
  { name: 'System coverage reports', step: npmRun('coverage:system', 'src/frontend') },
];

const REPORTS = [
  { name: 'Unit, backend', dir: 'src/backend/coverage' },
  { name: 'Unit, frontend', dir: 'src/frontend/coverage' },
  { name: 'System, backend', dir: 'coverage/system/backend' },
  { name: 'System, frontend', dir: 'coverage/system/frontend' },
];

function runStep({ name, step }) {
  console.log(`\n=== ${name} ===`);
  return { name, ok: runAlone(step) };
}

const results = STEPS.map(runStep);
console.log('\n=== Coverage reports ===');
for (const report of REPORTS) console.log(summaryLine(report, ROOT));
console.log('Playwright report -> src/frontend/test-artifacts/system/report/index.html');
const failed = results.filter((result) => !result.ok);
for (const { name } of failed) console.error(`FAILED: ${name}`);
process.exit(failed.length ? 1 : 0);
