import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const DATA_SOURCE = { name: 'synthetic data source' };
const GUIDE_FIXTURES_FLAG = '--guide-fixtures';
const GUIDE_LINES = ['synthetic guide report'];
const CURRICULUM_LINES = ['synthetic curriculum report', 'synthetic curriculum skips'];

const mocks = vi.hoisted(() => ({ withDatabase: vi.fn(), seedGuides: vi.fn(), seedCurricula: vi.fn(), reportFailureAndExit: vi.fn() }));

vi.mock('./data-source.js', () => ({ withDatabase: mocks.withDatabase }));
vi.mock('../guides/seed-guides.js', () => ({ seed: mocks.seedGuides }));
vi.mock('../curriculum/seed-curricula.js', () => ({ seed: mocks.seedCurricula }));
vi.mock('./failure-report.js', () => ({ reportFailureAndExit: mocks.reportFailureAndExit }));

const originalArgv = process.argv;

async function runCli(args: string[]): Promise<string[]> {
  const logged: string[] = [];
  vi.spyOn(console, 'log').mockImplementation((line: unknown) => void logged.push(String(line)));
  process.argv = ['node', 'seed.js', ...args];
  await import('./seed.js');
  return logged;
}

describe('db:seed', () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.withDatabase.mockImplementation((work: (dataSource: unknown) => Promise<void>) => work(DATA_SOURCE));
  });

  afterEach(() => {
    process.argv = originalArgv;
    vi.restoreAllMocks();
    for (const mock of Object.values(mocks)) mock.mockReset();
  });

  it('seeds the guides, then the curricula, with the options of the command line, and prints what each reports', async () => {
    mocks.seedGuides.mockResolvedValue(GUIDE_LINES);
    mocks.seedCurricula.mockResolvedValue(CURRICULUM_LINES);
    const logged = await runCli([GUIDE_FIXTURES_FLAG]);
    await vi.waitFor(() => expect(logged).toEqual([...GUIDE_LINES, ...CURRICULUM_LINES]));
    expect(mocks.seedGuides).toHaveBeenCalledWith(DATA_SOURCE, { guideFixtures: true });
    expect(mocks.seedCurricula).toHaveBeenCalledWith(DATA_SOURCE, { guideFixtures: true });
    expect(mocks.reportFailureAndExit).not.toHaveBeenCalled();
  });
});
