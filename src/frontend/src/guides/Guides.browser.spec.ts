import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import type { App as VueApp } from 'vue';
import { createMemoryHistory } from 'vue-router';
import { createOmniCourseApp } from '../app.js';
import { createAppRouter } from '../router.js';
import type { Guide, GuideListItem } from './api.js';
import { guideText } from './testing/guide-fixtures.js';
import { restoreMocksAfterCheckingCalls } from '../testing/fetch.js';
import { browserForcesColours, drawsRing, forceColours, outlineOf } from '../testing/forced-colours.js';

const LONG = 'ĐăngkýhọcphầntrongthờigianmởcổngtheothôngbáocủaPhòngĐàotạo';
const URL_LONG = `https://portal.example.com/${'DangKyHocPhan'.repeat(6)}`;

const text = guideText({
  title: LONG,
  portal: { name: LONG, url: URL_LONG, account: LONG },
  lastCheckedOn: '2026-05-01',
  outOfDate: true,
  changeNote: LONG,
  summary: LONG,
  when: { text: LONG, announcement: { label: URL_LONG, url: URL_LONG } },
  appliesTo: LONG,
  prepare: [{ text: LONG }],
  steps: [{ text: LONG, link: { label: URL_LONG, url: URL_LONG } }],
  notes: [{ text: LONG, source: { kind: 'team' } }],
  citations: [{ document: LONG, clause: 'Điều 7', url: URL_LONG }],
  ifPortalDown: LONG,
  portals: [{ name: LONG, url: URL_LONG, account: LONG, purpose: LONG }],
});
const LIST: GuideListItem[] = [{ id: 'zz-long', group: 'registration', texts: { vi: text } }];
const GUIDE: Guide = { id: 'zz-long', group: 'registration', texts: { vi: text } };

let app: VueApp | undefined;
let host: HTMLDivElement | undefined;
afterEach(() => {
  unmountApp();
  restoreMocksAfterCheckingCalls();
});

async function mountAt(path: string) {
  const router = createAppRouter(createMemoryHistory());
  await router.push(path);
  host = document.createElement('div');
  document.body.append(host);
  app = createOmniCourseApp(router);
  app.mount(host);
}

function unmountApp() {
  app?.unmount();
  host?.remove();
  app = host = undefined;
}

async function expectNoSidewaysScroll(path: string) {
  await mountAt(path);
  await expect.poll(() => document.body.textContent).toContain(LONG);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  unmountApp();
}

describe('guide pages in a real browser', () => {
  it.each([360, 768, 1280])('never scroll sideways at %i px', async (width) => {
    await page.viewport(width, 800);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => Response.json(String(input).endsWith('/guides/zz-long') ? GUIDE : { guides: LIST }));
    await expectNoSidewaysScroll('/guides');
    await expectNoSidewaysScroll('/guides/zz-long');
  });

  it('keeps a step link beside its text, not under the step number', async () => {
    await page.viewport(1280, 800);
    const step = { text: 'Open the “Forget Password” page.', link: { label: 'The portal’s “Forget Password” page', url: 'https://portal.example.com/forget-password' } };
    const guide: Guide = { id: 'zz-step-link', group: 'accounts-and-portals', texts: { en: guideText({ steps: [{ text: 'Sign in.' }, step] }) } };
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(guide));
    await mountAt('/guides/zz-step-link');
    await expect.poll(() => document.querySelector('[data-test=steps] a')).not.toBeNull();

    const item = document.querySelectorAll<HTMLLIElement>('[data-test=steps] > li')[1]!;
    const link = item.querySelector('a')!.getBoundingClientRect();
    const number = parseFloat(getComputedStyle(item, '::before').width);
    expect(link.left).toBeGreaterThanOrEqual(item.getBoundingClientRect().left + number);
    expect(link.width).toBeGreaterThan(4 * number);
  });

  describe.runIf(browserForcesColours)('under forced colours, which drop the glow of the search field', () => {
    afterEach(() => forceColours(false));

    it('rings the search field only while it has the focus', async () => {
      await forceColours(true);
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ guides: LIST }));
      await mountAt('/guides');
      await expect.poll(() => document.getElementById('guide-search')).not.toBeNull();
      const search = document.getElementById('guide-search')!;
      expect(outlineOf(search)).not.toSatisfy(drawsRing);

      search.focus();

      expect(outlineOf(search)).toSatisfy(drawsRing);
    });
  });
});
