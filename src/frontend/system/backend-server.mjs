import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import {
  BACKEND_COVERAGE_PORT_FILE,
  BACKEND_DIR,
  BACKEND_PORT,
  BACKEND_RAW_COVERAGE_DIR,
  FRONTEND_URL,
  isConnectionRefused,
  LOOPBACK_HOST,
  MAINTENANCE_DATABASE_URL,
  SYSTEM_DATABASE_NAME,
  SYSTEM_DATABASE_URL,
  unreachableDatabaseHint,
} from './environment.mjs';

const MAIN = path.join(BACKEND_DIR, 'dist/main.js');
const PREPARE_STEPS = [['dist/database/migrate.js'], ['dist/database/seed.js', '--guide-fixtures']];
const COVERAGE_PRELOAD = path.join(import.meta.dirname, 'backend-coverage-preload.mjs');
const MODEL_PRELOAD = path.join(import.meta.dirname, 'backend-model-preload.mjs');
const RATE_LIMITS_PRELOAD = path.join(import.meta.dirname, 'backend-rate-limits.mjs');
const STOP_SIGNALS = ['SIGTERM', 'SIGINT'];
const CANNOT_START_EXIT_CODE = 1;
const DROP_OWN_DATABASE = `DROP DATABASE IF EXISTS ${SYSTEM_DATABASE_NAME} WITH (FORCE)`;

function stopWith(hint) {
  console.error(hint);
  process.exit(CANNOT_START_EXIT_CODE);
}

async function connectOrExplain(client) {
  try {
    await client.connect();
  } catch (error) {
    if (!isConnectionRefused(error)) throw error;
    stopWith(unreachableDatabaseHint(MAINTENANCE_DATABASE_URL));
  }
}

async function claimCheckout(client) {
  const { rows } = await client.query('SELECT pg_try_advisory_lock($1) AS claimed', [BACKEND_PORT]);
  if (!rows[0].claimed) stopWith('Another system run of this checkout is still running. Wait for it, or use another checkout.');
}

if (!existsSync(MAIN)) throw new Error('Build the backend first: npm run build -w src/backend');
const databaseServer = new pg.Client({ connectionString: MAINTENANCE_DATABASE_URL });
await connectOrExplain(databaseServer);
await claimCheckout(databaseServer);
await databaseServer.query(DROP_OWN_DATABASE);
await databaseServer.query(`CREATE DATABASE ${SYSTEM_DATABASE_NAME}`);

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
  SMTP_HOST: '',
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
databaseServer.on('error', () => server.kill());
server.on('close', async (code) => {
  await databaseServer.query(DROP_OWN_DATABASE);
  await databaseServer.end();
  process.exit(code ?? 0);
});
