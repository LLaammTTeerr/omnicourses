import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { vietnamDate } from '../../config/time.js';
import { validateGuideSet } from '../validate-guide.js';
import { GUIDE_FILES } from './index.js';

const DIR = __dirname;
const CONTENT = readdirSync(DIR).filter((name) => /^[a-z0-9-]+\.(vi|en)\.ts$/.test(name));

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

  it('hold no test-only guide', () => {
    expect(GUIDE_FILES.filter((f) => f.id.startsWith('zz-'))).toEqual([]);
  });
});
