import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import {
  assertPrivateDatabase,
  BACKEND_COVERAGE_PORT_FILE,
  BACKEND_DIR,
  BACKEND_PORT,
  BACKEND_RAW_COVERAGE_DIR,
  databaseName,
  FRONTEND_URL,
  isConnectionRefused,
  LOOPBACK_HOST,
  maintenanceUrl,
  quoteIdentifier,
  SYSTEM_DATABASE_URL,
  unreachableDatabaseHint,
} from './environment.mjs';

const MAIN = path.join(BACKEND_DIR, 'dist/main.js');
const PREPARE_STEPS = [['dist/database/migrate.js'], ['dist/database/seed.js', '--guide-fixtures']];
const COVERAGE_PRELOAD = path.join(import.meta.dirname, 'backend-coverage-preload.mjs');
const MODEL_PRELOAD = path.join(import.meta.dirname, 'backend-model-preload.mjs');
const RATE_LIMITS_PRELOAD = path.join(import.meta.dirname, 'backend-rate-limits.mjs');
const STOP_SIGNALS = ['SIGTERM', 'SIGINT'];
const DATABASE_UNREACHABLE_EXIT_CODE = 1;

async function connectOrExplain(client, url) {
  try {
    await client.connect();
  } catch (error) {
    if (!isConnectionRefused(error)) throw error;
    console.error(unreachableDatabaseHint(url));
    process.exit(DATABASE_UNREACHABLE_EXIT_CODE);
  }
}

async function ensureDatabase(url) {
  const name = databaseName(url);
  const client = new pg.Client({ connectionString: maintenanceUrl(url) });
  await connectOrExplain(client, url);
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (rowCount > 0) return;
    await client.query(`CREATE DATABASE ${quoteIdentifier(name)}`);
    console.log(`Created the system test database ${name}.`);
  } finally {
    await client.end();
  }
}

if (!existsSync(MAIN)) throw new Error('Build the backend first: npm run build -w src/backend');
assertPrivateDatabase(SYSTEM_DATABASE_URL);
await ensureDatabase(SYSTEM_DATABASE_URL);

const { NODE_V8_COVERAGE: _unused, ...inherited } = process.env;
const env = {
  ...inherited,
  DATABASE_URL: SYSTEM_DATABASE_URL,
  PORT: String(BACKEND_PORT),
  LISTEN_HOST: LOOPBACK_HOST,
  NODE_ENV: 'test',
  CORS_ORIGIN: FRONTEND_URL,
  AI_BASE_URL: 'https://openrouter.ai/api/v1',
  AI_API_KEY: 'system-fixture-only',
  AI_MODEL_CHAT: 'pa5-system-model',
  OPENROUTER_API_KEY: '',
};

for (const step of PREPARE_STEPS) {
  const result = spawnSync(process.execPath, step, { cwd: BACKEND_DIR, env, stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

rmSync(BACKEND_RAW_COVERAGE_DIR, { recursive: true, force: true });
rmSync(BACKEND_COVERAGE_PORT_FILE, { force: true });
mkdirSync(BACKEND_RAW_COVERAGE_DIR, { recursive: true });

const server = spawn(process.execPath, ['--import', pathToFileURL(COVERAGE_PRELOAD).href, '--import', pathToFileURL(RATE_LIMITS_PRELOAD).href, '--import', pathToFileURL(MODEL_PRELOAD).href, MAIN], {
  cwd: BACKEND_DIR,
  env: { ...env, NODE_V8_COVERAGE: BACKEND_RAW_COVERAGE_DIR },
  stdio: 'inherit',
});
for (const signal of STOP_SIGNALS) process.on(signal, () => server.kill(signal));
server.on('close', (code) => process.exit(code ?? 0));
