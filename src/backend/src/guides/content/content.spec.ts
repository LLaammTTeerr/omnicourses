import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { vietnamDate } from '../../config/time.js';
import { NEVER_CHECKED, textKey } from '../guide-file.js';
import { isOutOfDate } from '../out-of-date.js';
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
  'apply-graduation.en': { version: 1, hash: 'e536752b48510b6153b15b81565306b58f3f8ba444da559f2f24d657b330c1f6' },
  'apply-graduation.vi': { version: 1, hash: '91b84ca8503c75de7fecd11c5a46b584bb46f04230553fdd3cfc512705257b75' },
  'find-timetable.en': { version: 1, hash: 'fd9031be09e2154082583da40aa2f126432907c35bc7fce9a520056ab8e30d40' },
  'find-timetable.vi': { version: 1, hash: '3082f131b6fe846d5df1e2a0beef6b377a52b5f1f4ae1e4437fa9d8018ce04bf' },
  'pay-tuition.en': { version: 1, hash: '74b049f55042f9b52a3c1bb2bb53349994547748e6640b0e5c53da18d3493fb1' },
  'pay-tuition.vi': { version: 1, hash: 'fba50d0b06f462905fa5ad4b8b7d2040d8baaa9ca9d2666bbd42d2b6322f342b' },
  'register-courses.en': { version: 1, hash: '05eb2dc54f3fc2e5f437ac1795940a8c7719b8b6f662f37db2c65c0a0d3bcedd' },
  'register-courses.vi': { version: 1, hash: '2c94b0d45c21da86d3868380e6793a08ea3a05e0500227e103393fa900a01749' },
  'register-internship.en': { version: 1, hash: '3977fd0be3cf03dc0157194cfce0405dcf1d2f8fa2f9eb50c52b4cb8454ceab8' },
  'register-internship.vi': { version: 1, hash: '57a387cf800e9b711bb5bcfacb2d3942784cc1bfec3159ed084f46082b8336cc' },
  'request-official-transcript.en': { version: 1, hash: '081a9863bc38c392178525392fd6f2ff28856107b4a09741871ea87116945b99' },
  'request-official-transcript.vi': { version: 1, hash: '25814c8e70dadf7c9bfc1449846e0b58bfdc3696a4c68ce5ec20f1e952cf5adb' },
  'submit-language-certificate.en': { version: 1, hash: '8cf89e8840563ded782f2e724217fa83dc5aadf72a0ea5535a52d76d99366648' },
  'submit-language-certificate.vi': { version: 1, hash: '5e88f2a0c5aa9f5890742e53080e04a3a0c04b918fb99ae61f86a735de29381b' },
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

  it('mark every guide nobody has checked as out of date, so readers see the warning', () => {
    const unchecked = GUIDE_FILES.filter((f) => f.lastChecked?.by === NEVER_CHECKED[f.lang].by);
    expect([...new Set(unchecked.map((f) => f.id))].sort()).toEqual([
      'apply-graduation',
      'find-timetable',
      'pay-tuition',
      'register-courses',
      'register-internship',
      'request-official-transcript',
      'submit-language-certificate',
    ]);
    expect(unchecked.filter((f) => !isOutOfDate(f.lastChecked!.on, vietnamDate(new Date())))).toEqual([]);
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
