import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, server, userEvent } from 'vitest/browser';
import type { App as VueApp } from 'vue';
import { createMemoryHistory } from 'vue-router';
import { createOmniCourseApp } from '../app.js';
import { LANG_STORAGE_KEY } from '../locale.js';
import { nameOf, onTopAtItsCentre, rendered, shiftTabBackThrough, TEXT_FIELD_CARET_INSET, topReserve, withMinimumFontSize } from '../testing/focus-in-view.js';
import { createAppRouter } from '../router.js';
import { GUIDE_GROUPS, type Guide, type GuideListItem } from './api.js';
import { guideText, listText } from './testing/guide-fixtures.js';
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
const LIST: GuideListItem[] = [{ id: 'zz-long', group: 'registration', texts: { vi: { ...text, outOfDate: false } } }];
const GUIDE: Guide = { id: 'zz-long', group: 'registration', texts: { vi: text } };
const MANY_GUIDES = 12;
const SHELF: GuideListItem[] = Array.from({ length: MANY_GUIDES }, (_, index) => ({
  id: `zz-shelf-${index}`,
  group: 'registration',
  texts: { vi: listText({ title: `Hướng dẫn thử ${index}` }) },
}));
const VIEWPORT_HEIGHT = 740;
const SHORT_PHONE_VIEWPORT_HEIGHT = 400;
const MAX_SEARCH_TO_MATCH_GAP = 160;
const NARROWEST_SUPPORTED_WIDTH = 360;
const DESKTOP_WIDTH = 1280;
const WIDTH_STEP = 10;
const OPEN_PORTAL_MIN_INSET = 6;

let app: VueApp | undefined;
let host: HTMLDivElement | undefined;
afterEach(() => {
  unmountApp();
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

  it('sets the names of the portals and the number of the others on one line', async () => {
    await page.viewport(DESKTOP_WIDTH, VIEWPORT_HEIGHT);
    const portals = ['Cổng một', 'Cổng hai', 'Cổng ba'].map((name, i) => ({ name, url: `https://portal${i}.example.com`, account: 'Tài khoản thử', purpose: 'Thử' }));
    const guides = [{ id: 'accounts-and-portals', group: 'accounts-and-portals', texts: { vi: listText({ title: 'Tài khoản thử' }) } }, ...portals.map((portal, i) => ({ id: `zz-portal-${i}`, group: 'registration', texts: { vi: listText({ title: portal.name, portal }) } }))];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ guides }));
    await mountAt('/guides');
    await expect.poll(() => host!.querySelector('[data-test="more-portals"]')).not.toBeNull();
    const tops = [...host!.querySelectorAll('[data-test="portal"], [data-test="more-portals"]')].map((chip) => {
      const words = document.createRange();
      words.selectNodeContents(chip);
      return Math.round(words.getBoundingClientRect().top);
    });
    expect(new Set(tops).size).toBe(1);
  });

  it('keeps room above and below a portal name that wraps inside the open button', async () => {
    await page.viewport(NARROWEST_SUPPORTED_WIDTH, VIEWPORT_HEIGHT);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(GUIDE));
    await mountAt('/guides/zz-long');
    await expect.poll(() => host!.querySelector('[data-test="open-portal"]')).not.toBeNull();
    const button = host!.querySelector('[data-test="open-portal"]')!;
    const words = document.createRange();
    words.selectNodeContents(button);
    const outer = button.getBoundingClientRect();
    const inner = words.getBoundingClientRect();
    expect(inner.top - outer.top).toBeGreaterThanOrEqual(OPEN_PORTAL_MIN_INSET);
    expect(outer.bottom - inner.bottom).toBeGreaterThanOrEqual(OPEN_PORTAL_MIN_INSET);
  });

  it('keeps the search field at the same height when the guides load', async () => {
    await page.viewport(NARROWEST_SUPPORTED_WIDTH, VIEWPORT_HEIGHT);
    let answer: (response: Response) => void = () => {};
    const pending = new Promise<Response>((resolve) => { answer = resolve; });
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => pending);
    await mountAt('/guides');

    const search = page.getByRole('searchbox');
    await expect.element(search).toBeVisible();
    await document.fonts.ready;
    const top = search.element().getBoundingClientRect().top;
    answer(Response.json({ guides: LIST }));

    await expect.poll(() => document.querySelector('[data-test="title"]')).not.toBeNull();
    expect(search.element().getBoundingClientRect().top).toBe(top);
  });

  it.each([VIEWPORT_HEIGHT, SHORT_PHONE_VIEWPORT_HEIGHT])('keeps the first search match near the field at 360 × %i', async (height) => {
    await page.viewport(NARROWEST_SUPPORTED_WIDTH, height);
    const guides = SHELF.slice(0, 3).map((guide, index) => ({
      ...guide,
      texts: { vi: listText({
        title: `Guide ${index}`,
        portal: { name: `Portal ${index}`, url: `https://portal${index}.example.edu/`, account: 'Test account' },
      }) },
    }));
    let answer: (response: Response) => void = () => {};
    const pending = new Promise<Response>((resolve) => { answer = resolve; });
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => pending);
    await mountAt('/guides');

    const search = page.getByRole('searchbox');
    await search.fill('Guide 1');
    answer(Response.json({ guides }));
    const match = page.getByRole('link', { name: 'Guide 1', exact: true });
    await expect.element(match).toBeVisible();
    const gap = match.element().getBoundingClientRect().top - search.element().getBoundingClientRect().bottom;
    expect(gap).toBeLessThanOrEqual(MAX_SEARCH_TO_MATCH_GAP);
  });

  it('lets guests find and focus a portal directly from the Guides list', async () => {
    await page.viewport(NARROWEST_SUPPORTED_WIDTH, VIEWPORT_HEIGHT);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ guides: [LIST[0], ...SHELF] }));
    await mountAt('/guides');

    await expect.poll(() => document.querySelector('.pub-head')).not.toBeNull();
    await expect.poll(() => document.querySelector('.featured')).not.toBeNull();
    const portal = document.querySelector<HTMLElement>(`.featured a[href="${URL_LONG}"]`)!;
    portal.focus();
    expect(document.activeElement).toBe(portal);
    expect(onTopAtItsCentre(portal)).toBe(true);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  });

  it.each([NARROWEST_SUPPORTED_WIDTH, DESKTOP_WIDTH])('puts the portal button before the steps or beside them, and keeps lines short, at %i px', async (width) => {
    await page.viewport(width, VIEWPORT_HEIGHT);
    const sentence = 'Mở trang và làm theo hướng dẫn. '.repeat(20);
    const guide: Guide = { id: 'zz-reading', group: 'registration', texts: { vi: guideText({ steps: Array.from({ length: 6 }, () => ({ text: sentence })), notes: [{ text: sentence, source: { kind: 'team' } }] }) } };
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(guide));
    await mountAt('/guides/zz-reading');
    await expect.poll(() => document.querySelector('[data-test=steps] li')).not.toBeNull();
    await document.fonts.ready;
    const portal = document.querySelector('[data-test="open-portal"]')!;
    const steps = document.querySelector('[data-test=steps]')!;
    if (width === DESKTOP_WIDTH) expect(portal.getBoundingClientRect().left).toBeGreaterThan(steps.getBoundingClientRect().right);
    else expect(portal.getBoundingClientRect().bottom).toBeLessThan(steps.getBoundingClientRect().top);

    const LONGEST_LINE = 82;
    const text = steps.querySelector('li > div')!.firstChild!;
    const range = document.createRange();
    range.selectNodeContents(text);
    expect(text.textContent!.trim().length / range.getClientRects().length).toBeLessThan(LONGEST_LINE);

    window.scrollTo(0, document.documentElement.scrollHeight / 3);
    await rendered();
    if (width === DESKTOP_WIDTH) expect(onTopAtItsCentre(portal as HTMLElement)).toBe(true);
  });

  it('fades the task row only on a side that has more to scroll', async () => {
    await page.viewport(NARROWEST_SUPPORTED_WIDTH, VIEWPORT_HEIGHT);
    const guides = GUIDE_GROUPS.map((group) => ({ ...SHELF[0]!, id: `zz-${group}`, group }));
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ guides }));
    await mountAt('/guides');
    await expect.poll(() => document.querySelector('[data-test="tasks"]')).not.toBeNull();
    const row = document.querySelector('[data-test="tasks"]')!;
    const faded = () => ['more-left', 'more-right'].filter((side) => row.classList.contains(side));
    await expect.poll(faded).toEqual(['more-right']);
    row.scrollLeft = 100;
    await expect.poll(faded).toEqual(['more-left', 'more-right']);
    row.scrollLeft = row.scrollWidth;
    await expect.poll(faded).toEqual(['more-left']);
    unmountApp();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ guides: SHELF }));
    await page.viewport(DESKTOP_WIDTH, VIEWPORT_HEIGHT);
    await mountAt('/guides');
    await expect.poll(() => document.querySelector('[data-test="tasks"]')).not.toBeNull();
    await rendered();
    expect(getComputedStyle(document.querySelector('[data-test="tasks"]')!).maskImage).toBe('none');
  });

  it('moves nothing when a guide or a portal is hovered', async () => {
    await page.viewport(DESKTOP_WIDTH, VIEWPORT_HEIGHT);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ guides: SHELF.slice(0, 3) }));
    await mountAt('/guides');
    await expect.poll(() => document.querySelectorAll('[data-test="title"]')).toHaveLength(3);
    await document.fonts.ready;
    const boxes = () => [...document.querySelectorAll('.guides *')].map((element) => JSON.stringify(element.getBoundingClientRect()));
    await expect.poll(() => document.querySelector('.swap-enter-active, .swap-leave-active')).toBeNull();
    const before = boxes();
    for (const target of document.querySelectorAll('.featured, .tile, .open')) {
      await userEvent.hover(target);
      expect(boxes()).toEqual(before);
    }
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

describe('keyboard focus below the visitor header', () => {
  async function openShelf(): Promise<HTMLElement> {
    await mountAt('/guides');
    await expect.poll(() => document.querySelectorAll('[data-test="title"]').length).toBe(SHELF.length);
    await document.fonts.ready;
    return document.querySelector('main')!;
  }

  it.each([
    [NARROWEST_SUPPORTED_WIDTH, 'vi'],
    [NARROWEST_SUPPORTED_WIDTH, 'en'],
    [DESKTOP_WIDTH, 'vi'],
    [DESKTOP_WIDTH, 'en'],
  ] as const)('keeps each guide link visible while shift-tabbing back up the list at %i px in %s', async (width, lang) => {
    await page.viewport(width, VIEWPORT_HEIGHT);
    localStorage.setItem(LANG_STORAGE_KEY, lang);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ guides: SHELF }));
    const main = await openShelf();
    window.scrollTo(0, document.documentElement.scrollHeight);
    document.querySelector<HTMLElement>('.pub-foot a')!.focus();
    const visited = await shiftTabBackThrough(main, document.querySelector('.pub-head')!);
    expect([...main.querySelectorAll('[data-test="title"]')].filter((title) => !visited.has(title)).map(nameOf), 'Shift+Tab passes every guide').toEqual([]);
  });

  it('reveals the search field when it receives focus under the visitor header', async () => {
    await page.viewport(NARROWEST_SUPPORTED_WIDTH, VIEWPORT_HEIGHT);
    localStorage.setItem(LANG_STORAGE_KEY, 'en');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ guides: SHELF }));
    await openShelf();
    const bar = document.querySelector('.pub-head')!;
    const search = document.getElementById('guide-search')!;
    const searchDocTop = search.getBoundingClientRect().top + window.scrollY;
    const PARTIAL_HIDE_OFFSET = 8;
    window.scrollTo(0, searchDocTop - bar.getBoundingClientRect().height + PARTIAL_HIDE_OFFSET);
    await rendered();
    expect(search.getBoundingClientRect().top).toBeLessThan(bar.getBoundingClientRect().bottom);
    search.focus({ preventScroll: true });
    await rendered();
    expect(search.getBoundingClientRect().top).toBeGreaterThanOrEqual(bar.getBoundingClientRect().bottom);
  });

  it('keeps the last portal link clear of the visitor header when moving focus back from the footer at 360 px in en', async () => {
    await page.viewport(NARROWEST_SUPPORTED_WIDTH, VIEWPORT_HEIGHT);
    localStorage.setItem(LANG_STORAGE_KEY, 'en');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ guides: SHELF }));
    await openShelf();
    const bar = document.querySelector('.pub-head')!;
    const link = [...document.querySelectorAll<HTMLElement>('.open')].at(-1)!;
    const footerLink = document.querySelector<HTMLElement>('.pub-foot a')!;
    host!.style.paddingBottom = `${VIEWPORT_HEIGHT}px`;
    const search = document.getElementById('guide-search');
    const linkDocTop = link.getBoundingClientRect().top + window.scrollY;
    const barHeight = bar.getBoundingClientRect().height;
    const PARTIAL_HIDE_OFFSETS = [10, 20];
    for (const offset of PARTIAL_HIDE_OFFSETS) {
      window.scrollTo(0, linkDocTop - barHeight + offset);
      await rendered();
      expect(link.getBoundingClientRect().top).toBeLessThan(bar.getBoundingClientRect().bottom);
      footerLink.focus({ preventScroll: true });
      await rendered();
      await userEvent.tab({ shift: true });
      if (server.browser === 'webkit' && document.activeElement === search) link.focus();
      await rendered();
      expect(document.activeElement).toBe(link);
      expect(link.getBoundingClientRect().top).toBeGreaterThanOrEqual(bar.getBoundingClientRect().bottom);
      expect(onTopAtItsCentre(link)).toBe(true);
    }
  });

  it.each(['en', 'vi'] as const)('reserves the height of the header when the page scrolls to a control, at every width, in %s', async (lang) => {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ guides: SHELF }));
    const shortfalls: string[] = [];
    for (let width = NARROWEST_SUPPORTED_WIDTH; width <= DESKTOP_WIDTH; width += WIDTH_STEP) {
      await page.viewport(width, VIEWPORT_HEIGHT);
      await openShelf();
      const reserve = topReserve();
      const header = document.querySelector('.pub-head')!.getBoundingClientRect().height;
      if (!(reserve >= header + TEXT_FIELD_CARET_INSET)) shortfalls.push(`${width} px: reserve ${reserve}, header ${header}`);
      unmountApp();
    }
    expect(shortfalls).toEqual([]);
  });

  it.each(['en', 'vi'] as const)('keeps the reserve below a header that a minimum font size makes taller, at every width, in %s', async (lang) => {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ guides: SHELF }));
    await page.viewport(DESKTOP_WIDTH, VIEWPORT_HEIGHT);
    await openShelf();
    const header = document.querySelector('.pub-head')!;
    const usual = header.getBoundingClientRect().height;

    withMinimumFontSize('.pub-head');
    await expect.poll(() => header.getBoundingClientRect().height, { message: 'the header grows' }).toBeGreaterThan(usual);
    const shortfalls: string[] = [];
    for (let width = NARROWEST_SUPPORTED_WIDTH; width <= DESKTOP_WIDTH; width += WIDTH_STEP) {
      await page.viewport(width, VIEWPORT_HEIGHT);
      await rendered();
      const reserve = topReserve();
      const height = header.getBoundingClientRect().height;
      if (!(reserve >= height + TEXT_FIELD_CARET_INSET)) shortfalls.push(`${width} px: reserve ${reserve}, header ${height}`);
    }
    expect(shortfalls).toEqual([]);
  });
});
