import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SYSTEM_DATABASE_NAME = 'pa5_system';
export const MAINTENANCE_DATABASE_NAME = 'postgres';
const SHARED_DATABASE_NAMES = ['omnicourse', MAINTENANCE_DATABASE_NAME];
export const SYSTEM_DATABASE_URL = process.env.SYSTEM_DATABASE_URL ?? `postgres://omnicourse:omnicourse@localhost:5432/${SYSTEM_DATABASE_NAME}`;

export const BACKEND_PORT = 3310;
export const FRONTEND_PORT = 4310;
export const BACKEND_URL = `http://localhost:${BACKEND_PORT}`;
export const API_URL = `${BACKEND_URL}/api`;
export const FRONTEND_URL = `http://localhost:${FRONTEND_PORT}`;
export const LOOPBACK_HOST = '127.0.0.1';
export const TAKE_COVERAGE_PATH = '/take-coverage';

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

export const databaseName = (url) => decodeURIComponent(new URL(url).pathname.slice(1));

export const quoteIdentifier = (name) => `"${name.replaceAll('"', '""')}"`;

export function maintenanceUrl(url) {
  const maintenance = new URL(url);
  maintenance.pathname = `/${MAINTENANCE_DATABASE_NAME}`;
  return maintenance.toString();
}

const CONNECTION_REFUSED = 'ECONNREFUSED';

export const isConnectionRefused = (error) => error?.code === CONNECTION_REFUSED;

export function unreachableDatabaseHint(url) {
  return `System tests cannot reach PostgreSQL at ${new URL(url).host}. Start it with npm run db:up, or point SYSTEM_DATABASE_URL at a running server.`;
}

export function assertPrivateDatabase(url) {
  const name = databaseName(url);
  if (SHARED_DATABASE_NAMES.includes(name)) {
    throw new Error(`System tests refuse the shared database "${name}": point SYSTEM_DATABASE_URL at a private one such as ${SYSTEM_DATABASE_NAME}.`);
  }
}
