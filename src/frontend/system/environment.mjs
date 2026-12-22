import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIRST_PORT = 20_000;
const PORT_PAIRS = 6_000;
const DATABASE_SUFFIX_BYTES = 4;

export function ownedBy(checkoutDir) {
  const digest = createHash('sha256').update(checkoutDir).digest();
  const backendPort = FIRST_PORT + 2 * (digest.readUInt32BE() % PORT_PAIRS);
  return { backendPort, frontendPort: backendPort + 1, database: `pa5_system_${digest.toString('hex', 0, DATABASE_SUFFIX_BYTES)}` };
}

export const FRONTEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const REPO_DIR = path.resolve(FRONTEND_DIR, '../..');
export const BACKEND_DIR = path.join(REPO_DIR, 'src/backend');
export const SYSTEM_ARTIFACTS_DIR = path.join(FRONTEND_DIR, 'test-artifacts/system');
export const FRONTEND_BUILD_DIR = path.join(SYSTEM_ARTIFACTS_DIR, 'build');
export const FRONTEND_RAW_COVERAGE_DIR = path.join(SYSTEM_ARTIFACTS_DIR, 'frontend-raw');
export const BACKEND_RAW_COVERAGE_DIR = path.join(SYSTEM_ARTIFACTS_DIR, 'backend-raw');
export const BACKEND_COVERAGE_PORT_FILE = path.join(SYSTEM_ARTIFACTS_DIR, 'backend-coverage-port');
export const SYSTEM_COVERAGE_DIR = path.join(REPO_DIR, 'coverage/system');
export const FRONTEND_SYSTEM_COVERAGE_DIR = path.join(SYSTEM_COVERAGE_DIR, 'frontend');
export const BACKEND_SYSTEM_COVERAGE_DIR = path.join(SYSTEM_COVERAGE_DIR, 'backend');

const OWN = ownedBy(REPO_DIR);
export const BACKEND_PORT = OWN.backendPort;
export const FRONTEND_PORT = OWN.frontendPort;
export const BACKEND_URL = `http://localhost:${BACKEND_PORT}`;
export const API_URL = `${BACKEND_URL}/api`;
export const FRONTEND_URL = `http://localhost:${FRONTEND_PORT}`;
export const LOOPBACK_HOST = '127.0.0.1';
export const TAKE_COVERAGE_PATH = '/take-coverage';

const DATABASE_SERVER = process.env.DATABASE_URL ?? 'postgres://omnicourse:omnicourse@localhost:5432/omnicourse';

function onDatabaseServer(database) {
  const url = new URL(DATABASE_SERVER);
  url.pathname = `/${database}`;
  return url.toString();
}

export const SYSTEM_DATABASE_NAME = OWN.database;
export const SYSTEM_DATABASE_URL = onDatabaseServer(SYSTEM_DATABASE_NAME);
export const MAINTENANCE_DATABASE_URL = onDatabaseServer('postgres');

const CONNECTION_REFUSED = 'ECONNREFUSED';

export const isConnectionRefused = (error) => error?.code === CONNECTION_REFUSED;

export function unreachableDatabaseHint(url) {
  return `System tests cannot reach PostgreSQL at ${new URL(url).host}. Start it with npm run db:up, or point DATABASE_URL at a running server.`;
}
