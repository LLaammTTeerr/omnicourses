import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FAILURE_EXIT_CODE } from '../database/failure-report.js';

const USER_ID = '00000000-0000-4000-8000-000000000001';
const SECRET_VALUE = 'synthetic-secret-value';
const REFUSAL = 'synthetic refusal reason';
const DATA_SOURCE = { name: 'synthetic data source' };

const mocks = vi.hoisted(() => ({ withDatabase: vi.fn(), bootstrapAccessManager: vi.fn() }));

vi.mock('../database/data-source.js', () => ({ withDatabase: mocks.withDatabase }));
vi.mock('./access-admin.service.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./access-admin.service.js')>()),
  bootstrapAccessManager: mocks.bootstrapAccessManager,
}));

const originalArgv = process.argv;

interface CliRun {
  printed: string[];
  logged: string[];
  exitCode: Promise<unknown>;
}

async function refusalClass() {
  return (await import('./access-admin.service.js')).BootstrapRefused;
}

async function runCli(args: string[]): Promise<CliRun> {
  const printed: string[] = [];
  const logged: string[] = [];
  vi.spyOn(console, 'error').mockImplementation((line: unknown) => void printed.push(String(line)));
  vi.spyOn(console, 'log').mockImplementation((line: unknown) => void logged.push(String(line)));
  const exitCode = new Promise((resolve) => {
    vi.spyOn(process, 'exit').mockImplementation(((code: unknown) => resolve(code)) as never);
  });
  process.argv = ['node', 'bootstrap-cli.js', ...args];
  await import('./bootstrap-cli.js');
  return { printed, logged, exitCode };
}

describe('bootstrap-cli', () => {
  beforeEach(() => vi.resetModules());

  afterEach(() => {
    process.argv = originalArgv;
    vi.restoreAllMocks();
    mocks.withDatabase.mockReset();
    mocks.bootstrapAccessManager.mockReset();
  });

  it.each([[[]], [['--user-id']], [['--user-id', 'not-a-uuid']]])('prints the usage and exits with the failure code for %j', async (args) => {
    const run = await runCli(args);
    expect(await run.exitCode).toBe(FAILURE_EXIT_CODE);
    expect(run.printed[0]).toMatch(/^Usage: npm run admin:bootstrap/);
  });

  it('makes the user an access manager and says so', async () => {
    mocks.withDatabase.mockImplementation((work: (dataSource: unknown) => Promise<void>) => work(DATA_SOURCE));
    const run = await runCli(['--user-id', USER_ID]);
    await vi.waitFor(() => expect(run.logged).toEqual([`${USER_ID} is now an access manager.`]));
    expect(mocks.bootstrapAccessManager).toHaveBeenCalledWith(DATA_SOURCE, USER_ID);
    expect(process.exit).not.toHaveBeenCalled();
  });

  it('prints the reason of a refused bootstrap', async () => {
    const BootstrapRefused = await refusalClass();
    mocks.withDatabase.mockRejectedValue(new BootstrapRefused(REFUSAL));
    const run = await runCli(['--user-id', USER_ID]);
    expect(await run.exitCode).toBe(FAILURE_EXIT_CODE);
    expect(run.printed).toEqual([REFUSAL]);
  });

  it('prints the kind of an unexpected failure, never its message', async () => {
    mocks.withDatabase.mockRejectedValue(new TypeError(SECRET_VALUE));
    const run = await runCli(['--user-id', USER_ID]);
    expect(await run.exitCode).toBe(FAILURE_EXIT_CODE);
    expect(run.printed).toHaveLength(1);
    expect(run.printed[0]).toContain('TypeError');
    expect(run.printed[0]).not.toContain(SECRET_VALUE);
  });
});
