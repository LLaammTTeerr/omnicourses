import { existsSync, readFileSync } from 'node:fs';
import { BACKEND_COVERAGE_PORT_FILE, LOOPBACK_HOST, TAKE_COVERAGE_PATH } from './environment.mjs';

export default async function takeBackendCoverage(): Promise<void> {
  if (!existsSync(BACKEND_COVERAGE_PORT_FILE)) {
    console.warn(`No backend coverage endpoint (${BACKEND_COVERAGE_PORT_FILE} is missing): the backend system report will be skipped.`);
    return;
  }
  const port = readFileSync(BACKEND_COVERAGE_PORT_FILE, 'utf8').trim();
  const response = await fetch(`http://${LOOPBACK_HOST}:${port}${TAKE_COVERAGE_PATH}`, { method: 'POST' });
  if (!response.ok) console.warn(`The backend coverage endpoint answered ${response.status}: the backend system report may be skipped.`);
}
