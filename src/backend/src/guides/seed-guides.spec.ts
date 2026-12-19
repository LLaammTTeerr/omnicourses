import { afterEach, describe, expect, it, vi } from 'vitest';
import { guideFixtures } from './testing/guide-fixtures.js';
import { contentHash, seed } from './seed-guides.js';
import type { GuideFile } from './guide-file.js';

const file = guideFixtures('2026-11-13')[0]!;

describe('contentHash', () => {
  it('ignores key order', () => {
    const reordered = Object.fromEntries(Object.entries(file).reverse()) as typeof file;
    expect(contentHash(reordered)).toBe(contentHash(file));
  });

  it('ignores the last-checked date, so a re-check needs no new version', () => {
    expect(contentHash({ ...file, lastChecked: { on: '2027-01-02', by: 'Someone else' } })).toBe(contentHash(file));
  });

  it('changes with any text a reader sees', () => {
    expect(contentHash({ ...file, steps: [{ text: 'Another step.' }] })).not.toBe(contentHash(file));
    expect(contentHash({ ...file, title: 'Another title' })).not.toBe(contentHash(file));
  });
});

describe('seed', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('refuses the test guides on a production server, where they would be published, before touching the database', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const dataSource = { transaction: vi.fn() };
    await expect(seed(dataSource as never, { guideFixtures: true })).rejects.toThrow(
      '--guide-fixtures publishes the zz-* test guides: refused when NODE_ENV is production',
    );
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });
});

describe('contentHash of a loaded file', () => {
  const loaded: GuideFile = {
    id: 'zz-hash',
    lang: 'en',
    status: 'published',
    version: 1,
    changeNote: 'First version.',
    lastChecked: { on: '2026-11-01', by: 'Test team' },
    group: 'registration',
    title: 'Hash sample',
    keywords: ['first', 'second'],
    summary: 'A summary.',
    when: { text: 'Each term.' },
    appliesTo: 'All programs',
    portal: { name: 'Portal', url: 'https://portal.example.com', account: 'Student account' },
    steps: [{ text: 'Sign in.' }, { text: 'Register.' }],
  };
  const LOADED_HASH = 'fff9c1db759229243a3b5faa6da298b244296275876235b9cebb115365d817f7';

  it('stays the hash already stored in the database, so the next seed accepts the unchanged file', () => {
    expect(contentHash(loaded)).toBe(LOADED_HASH);
  });

  it('ignores a field written as undefined, which the stored content leaves out too', () => {
    const withUndefined = { ...loaded, ifPortalDown: undefined } as unknown as GuideFile;
    expect(contentHash(withUndefined)).toBe(contentHash(loaded));
  });
});
