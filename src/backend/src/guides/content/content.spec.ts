import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { vietnamDate } from '../../config/time.js';
import { textKey } from '../guide-file.js';
import { contentHash } from '../seed-guides.js';
import { validateGuideSet } from '../validate-guide.js';
import { GUIDE_FILES } from './index.js';

const DIR = __dirname;
const CONTENT = readdirSync(DIR).filter((name) => /^[a-z0-9-]+\.(vi|en)\.ts$/.test(name));
const published = GUIDE_FILES.filter((file) => file.status === 'published').map((file) => [textKey(file), file] as const);
const PUBLISHED_PINS: Readonly<Record<string, { version: number; hash: string }>> = {
  'accounts-and-portals.en': { version: 1, hash: '46df35dceb153f0eee4811f10acbda53cdfb8eed9347177c2c5832ef14912ed3' },
  'accounts-and-portals.vi': { version: 1, hash: '4fd8e433150ba52558c4020f7fa49bae81c9f214ae7cf76223e389f5d74fefc4' },
  'grades-and-transcript.en': { version: 2, hash: '133ec6bfb1dd3571924466ba3648af7679ece2afb11bbbe65dd7e09e3e12bcc7' },
  'grades-and-transcript.vi': { version: 2, hash: 'cecf92e0376f46efe3566c05b6e7faf30fd5f03e87c12c0a439605070a027100' },
};
const PIN_ADVICE = 'the deploy stops at a published text that changed under the same version: raise version, write changeNote, then pin the new hash here';

describe('guide content files', () => {
  it('pass every check the seed runs, the G01 portal board included', () => {
    expect(validateGuideSet(GUIDE_FILES, vietnamDate(new Date()))).toEqual([]);
  });

  it('are all listed in index.ts, each named after its id and language', () => {
    expect(GUIDE_FILES.map((f) => `${f.id}.${f.lang}.ts`).sort()).toEqual([...CONTENT].sort());
  });

  it('share the folder with nothing but the index, this test and the README', () => {
    expect(readdirSync(DIR).filter((name) => !CONTENT.includes(name)).sort()).toEqual(['README.md', 'content.spec.ts', 'index.ts']);
  });

  it('give each portal address its own name in each language, so the portal list never shows two entries alike (#747)', () => {
    const published = GUIDE_FILES.filter((f) => f.status === 'published');
    for (const lang of new Set(published.map((f) => f.lang))) {
      const names = new Map<string, Set<string>>();
      for (const { portal } of published.filter((f) => f.lang === lang)) names.set(portal.name, (names.get(portal.name) ?? new Set()).add(portal.url));
      expect([...names].filter(([, urls]) => urls.size > 1).map(([name]) => name), lang).toEqual([]);
    }
  });

  it.each(published)('%s keeps its pinned text', (key, file) => {
    expect({ version: file.version, hash: contentHash(file) }, PIN_ADVICE).toEqual(PUBLISHED_PINS[key]);
  });

  it('pins no guide that is not published any more', () => {
    expect(Object.keys(PUBLISHED_PINS).filter((pinned) => !published.some(([key]) => key === pinned))).toEqual([]);
  });

  it('hold no test-only guide', () => {
    expect(GUIDE_FILES.filter((f) => f.id.startsWith('zz-'))).toEqual([]);
  });
});
