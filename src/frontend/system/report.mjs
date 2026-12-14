import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import {
  BACKEND_DIR,
  BACKEND_RAW_COVERAGE_DIR,
  BACKEND_SYSTEM_COVERAGE_DIR,
  FRONTEND_DIR,
  FRONTEND_RAW_COVERAGE_DIR,
  FRONTEND_SYSTEM_COVERAGE_DIR,
  SYSTEM_COVERAGE_DIR,
} from './environment.mjs';
import { hasV8Dumps, recordSkip } from '../../../scripts/coverage-summary.mjs';

const REPORTERS = ['text-summary', 'html', 'json-summary'];
const SEED_CODE = [
  'src/database/seed.ts',
  'src/database/seed-options.ts',
  'src/common/seeder.ts',
  'src/curriculum/seed-curricula.ts',
  'src/curriculum/seeds/**',
  'src/guides/seed-guides.ts',
  'src/guides/content/**',
];
const SERVER_UNLOADED = [
  'src/advisor/regulations/regulation-document.ts',
  'src/advisor/handbook/handbook-document.ts',
  'src/advisor/rt77/rt77-cases.ts',
  'src/advisor/rt77/rt77-round2-cases.ts',
  'src/advisor/retrieval/labelled-questions.ts',
  'src/advisor/red-team/red-team-cases.ts',
  'src/guides/validate-guide.ts',
  'src/openapi-document.ts',
  'src/openapi.ts',
];
const includeUnloaded = process.argv.includes('--include-unloaded');
const backendReportDir = includeUnloaded ? path.join(SYSTEM_COVERAGE_DIR, 'backend-including-unloaded') : BACKEND_SYSTEM_COVERAGE_DIR;
const BACKEND_EXCLUDES = ['src/**/*.spec.ts', 'src/**/testing/**', 'src/database/migrations/**', 'src/main.ts', 'src/**/*.live-spec.ts', ...SEED_CODE, ...(includeUnloaded ? [] : SERVER_UNLOADED)];
const NO_BACKEND_DUMPS = `no backend coverage dumps in ${BACKEND_RAW_COVERAGE_DIR}: the system tests did not reach the backend's coverage endpoint before the servers stopped (see report/assignments/PA5/README.md)`;
const resolveBin = createRequire(import.meta.url).resolve;

function run(bin, args, cwd) {
  return spawnSync(process.execPath, [resolveBin(bin), ...args], { cwd, stdio: 'inherit' }).status ?? 1;
}

function reportFrontend() {
  rmSync(FRONTEND_SYSTEM_COVERAGE_DIR, { recursive: true, force: true });
  console.log(`\nSystem coverage, frontend (Istanbul): ${FRONTEND_SYSTEM_COVERAGE_DIR}`);
  return run(
    'nyc/bin/nyc.js',
    ['report', '--extension', '.ts', '--extension', '.vue', '--temp-dir', FRONTEND_RAW_COVERAGE_DIR, '--report-dir', FRONTEND_SYSTEM_COVERAGE_DIR, ...REPORTERS.map((r) => `--reporter=${r}`)],
    FRONTEND_DIR,
  );
}

function reportBackend() {
  rmSync(backendReportDir, { recursive: true, force: true });
  if (!hasV8Dumps(BACKEND_RAW_COVERAGE_DIR)) {
    recordSkip(backendReportDir, NO_BACKEND_DUMPS);
    console.error(`\nSystem coverage, backend: skipped, ${NO_BACKEND_DUMPS}`);
    return 1;
  }
  console.log(`\nSystem coverage, backend (V8 through c8): ${backendReportDir}`);
  return run(
    'c8/bin/c8.js',
    [
      'report',
      '--temp-directory', BACKEND_RAW_COVERAGE_DIR,
      '--reports-dir', backendReportDir,
      '--all', '--src', 'src',
      '--include', 'src/**/*.ts',
      ...BACKEND_EXCLUDES.flatMap((pattern) => ['--exclude', pattern]),
      '--exclude-after-remap',
      ...REPORTERS.flatMap((r) => ['--reporter', r]),
    ],
    BACKEND_DIR,
  );
}

process.exit(Math.max(reportFrontend(), reportBackend()));
