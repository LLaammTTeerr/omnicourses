import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const DATA_SOURCE = { name: 'synthetic data source' };
const APPLIED = [{ name: 'CreateSyntheticTable1000000000001' }, { name: 'AddSyntheticColumn1000000000002' }];

const mocks = vi.hoisted(() => ({ withDatabase: vi.fn(), migrate: vi.fn(), reportFailureAndExit: vi.fn() }));

vi.mock('./data-source.js', () => ({ withDatabase: mocks.withDatabase, migrate: mocks.migrate }));
vi.mock('./failure-report.js', () => ({ reportFailureAndExit: mocks.reportFailureAndExit }));

async function runCli(): Promise<string[]> {
  const logged: string[] = [];
  vi.spyOn(console, 'log').mockImplementation((line: unknown) => void logged.push(String(line)));
  await import('./migrate.js');
  return logged;
}

describe('db:migrate', () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.withDatabase.mockImplementation((work: (dataSource: unknown) => Promise<void>) => work(DATA_SOURCE));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    for (const mock of Object.values(mocks)) mock.mockReset();
  });

  it('applies the pending migrations to the database and names them', async () => {
    mocks.migrate.mockResolvedValue(APPLIED);
    const logged = await runCli();
    await vi.waitFor(() => expect(logged).toEqual(['Applied: CreateSyntheticTable1000000000001, AddSyntheticColumn1000000000002']));
    expect(mocks.migrate).toHaveBeenCalledWith(DATA_SOURCE);
    expect(mocks.reportFailureAndExit).not.toHaveBeenCalled();
  });
});
