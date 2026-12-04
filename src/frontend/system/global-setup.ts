import { mkdirSync, rmSync } from 'node:fs';
import { FRONTEND_RAW_COVERAGE_DIR } from './environment.mjs';

export default function resetFrontendCoverage(): void {
  rmSync(FRONTEND_RAW_COVERAGE_DIR, { recursive: true, force: true });
  mkdirSync(FRONTEND_RAW_COVERAGE_DIR, { recursive: true });
}
