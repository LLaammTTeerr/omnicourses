import { BACKEND_DIR } from './environment.mjs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { PASSWORD_ATTEMPTS, THROTTLERS } = await import(pathToFileURL(path.join(BACKEND_DIR, 'dist/auth/rate-limits.js')).href);
const SYSTEM_REQUEST_LIMIT = 1_000;
PASSWORD_ATTEMPTS.limit = SYSTEM_REQUEST_LIMIT;
for (const throttler of THROTTLERS) throttler.limit = SYSTEM_REQUEST_LIMIT;
