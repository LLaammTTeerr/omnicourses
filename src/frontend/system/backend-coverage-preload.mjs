import { writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { takeCoverage } from 'node:v8';
import { BACKEND_COVERAGE_PORT_FILE, LOOPBACK_HOST, TAKE_COVERAGE_PATH } from './environment.mjs';

const STOP_SIGNALS = ['SIGTERM', 'SIGINT'];
const ANY_FREE_PORT = 0;
const NO_CONTENT = 204;
const NOT_FOUND = 404;

for (const signal of STOP_SIGNALS) process.once(signal, () => process.exit(0));

const endpoint = createServer((request, response) => {
  if (request.method !== 'POST' || request.url !== TAKE_COVERAGE_PATH) return void response.writeHead(NOT_FOUND).end();
  takeCoverage();
  response.writeHead(NO_CONTENT).end();
});
endpoint.listen(ANY_FREE_PORT, LOOPBACK_HOST, () => writeFileSync(BACKEND_COVERAGE_PORT_FILE, String(endpoint.address().port)));
endpoint.unref();
