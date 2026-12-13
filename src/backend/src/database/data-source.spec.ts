import pg from 'pg';
import { DataSource } from 'typeorm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { withDatabase } from './data-source.js';

const ENV_FILE_DATABASE_URL = 'postgres://synthetic:synthetic@env-file.invalid/synthetic';
const RESULT = { synthetic: 'result' };

const mocks = vi.hoisted(() => ({ loadEnvFiles: vi.fn() }));

vi.mock('../config/env.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../config/env.js')>()),
  loadEnvFiles: mocks.loadEnvFiles,
}));

function connections() {
  const steps: string[] = [];
  const initialize = vi.spyOn(DataSource.prototype, 'initialize').mockImplementation(async function (this: DataSource) {
    steps.push('initialize');
    return this;
  });
  vi.spyOn(DataSource.prototype, 'destroy').mockImplementation(async () => void steps.push('destroy'));
  return { steps, initialize };
}

describe('data source', () => {
  it('reads a PostgreSQL date as its YYYY-MM-DD text', () => {
    expect(pg.types.getTypeParser(pg.types.builtins.DATE)('2026-11-25')).toBe('2026-11-25');
  });
});

describe('withDatabase', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    mocks.loadEnvFiles.mockReset();
  });

  it('connects to the DATABASE_URL of the env files when the environment sets none', async () => {
    connections();
    vi.stubEnv('DATABASE_URL', undefined);
    mocks.loadEnvFiles.mockImplementation(() => vi.stubEnv('DATABASE_URL', ENV_FILE_DATABASE_URL));
    const url = await withDatabase(async (dataSource) => (dataSource.options as { url?: string }).url);
    expect(url).toBe(ENV_FILE_DATABASE_URL);
  });

  it('hands the work the connected data source, returns its result, then disconnects', async () => {
    const { steps, initialize } = connections();
    const work = vi.fn(async () => {
      steps.push('work');
      return RESULT;
    });
    await expect(withDatabase(work)).resolves.toBe(RESULT);
    expect(work).toHaveBeenCalledWith(initialize.mock.contexts[0]);
    expect(steps).toEqual(['initialize', 'work', 'destroy']);
  });

  it('disconnects when the work fails, and passes the failure on', async () => {
    const { steps } = connections();
    const failure = new Error('synthetic failure');
    const work = async () => {
      steps.push('work');
      throw failure;
    };
    await expect(withDatabase(work)).rejects.toBe(failure);
    expect(steps).toEqual(['initialize', 'work', 'destroy']);
  });
});
