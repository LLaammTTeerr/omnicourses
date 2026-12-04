import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { assertPrivateDatabase, BACKEND_DIR, BACKEND_PORT, BACKEND_RAW_COVERAGE_DIR, FRONTEND_URL, SYSTEM_DATABASE_URL } from './environment.mjs';

const MAIN = path.join(BACKEND_DIR, 'dist/main.js');
const PREPARE_STEPS = ['dist/database/migrate.js', 'dist/database/seed.js'];
const FLUSH_ON_SIGNAL = path.join(import.meta.dirname, 'flush-coverage-on-signal.mjs');
const STOP_SIGNALS = ['SIGTERM', 'SIGINT'];

if (!existsSync(MAIN)) throw new Error('Build the backend first: npm run build -w src/backend');
assertPrivateDatabase(SYSTEM_DATABASE_URL);

const { NODE_V8_COVERAGE: _unused, ...inherited } = process.env;
const env = {
  ...inherited,
  DATABASE_URL: SYSTEM_DATABASE_URL,
  PORT: String(BACKEND_PORT),
  CORS_ORIGIN: FRONTEND_URL,
  AI_API_KEY: '',
  OPENROUTER_API_KEY: '',
};

for (const step of PREPARE_STEPS) {
  const result = spawnSync(process.execPath, [step], { cwd: BACKEND_DIR, env, stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

rmSync(BACKEND_RAW_COVERAGE_DIR, { recursive: true, force: true });
mkdirSync(BACKEND_RAW_COVERAGE_DIR, { recursive: true });

const server = spawn(process.execPath, ['--import', FLUSH_ON_SIGNAL, MAIN], {
  cwd: BACKEND_DIR,
  env: { ...env, NODE_V8_COVERAGE: BACKEND_RAW_COVERAGE_DIR },
  stdio: 'inherit',
});
for (const signal of STOP_SIGNALS) process.on(signal, () => server.kill(signal));
server.on('close', (code) => process.exit(code ?? 0));
