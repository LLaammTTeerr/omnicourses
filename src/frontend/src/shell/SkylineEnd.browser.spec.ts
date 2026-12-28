import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { CONSENTED } from '../advisor/testing/fixtures.js';
import App from '../App.vue';
import { degreeAudit } from '../audit/testing/fixtures.js';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { browserForcesColours, forceColours } from '../testing/forced-colours.js';
import { onScreen } from '../testing/on-screen.js';
import { emulatePrint } from '../testing/print-media.js';
import { setup } from '../testing/signed-in.js';

const VIEWPORTS = [
  [1280, 800],
  [390, 780],
] as const;
const AUDIT_DELAY_MS = 600;
const PIXEL_TOLERANCE = 1;
const LAYOUT_SHIFT = 'layout-shift';

interface LayoutShift extends PerformanceEntry {
  sources: { node: Node | null }[];
}

let wrapper: VueWrapper | undefined;
let host: HTMLDivElement;

beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'));
});

afterEach(async () => {
  await emulatePrint(false);
  await forceColours(false);
  wrapper?.unmount();
  host.remove();
  vi.restoreAllMocks();
});

async function open(path: string, signedIn = true): Promise<void> {
  mockApi({
    'GET /admin/grants': { programs: [], permissions: [] },
    'GET /notifications/unread-count': { unread: 0 },
    'GET /users/me/audit': async () => {
      await new Promise((resolve) => setTimeout(resolve, AUDIT_DELAY_MS));
      return Response.json(degreeAudit());
    },
    'GET /plans': { plans: [] },
    'GET /notifications': { notifications: [], nextBefore: null },
    'GET /academic-calendar': { events: [] },
    'GET /advisor/consent': CONSENTED,
  });
  const app = await setup(path, { signedIn });
  wrapper = mount(App, { attachTo: host, global: { plugins: [app.pinia, app.router] } });
}

const skylines = () => [...document.querySelectorAll<HTMLElement>('[data-test="skyline"]')];
const paper = () => getComputedStyle(document.querySelector('.column')!).backgroundImage;
const paperGrid = () => getComputedStyle(document.querySelector('.column')!).backgroundSize;
const dashboardDrawn = () => vi.waitFor(() => expect(document.querySelector('[data-test="stats"]')).not.toBeNull(), { timeout: 10_000 });

it.each(VIEWPORTS)('stands once at the bottom of a short page at %i × %i', async (width, height) => {
  await page.viewport(width, height);
  await open('/plans');

  expect(skylines()).toHaveLength(1);
  expect(skylines()[0]!.getAttribute('aria-hidden')).toBe('true');
  expect(Math.abs(skylines()[0]!.getBoundingClientRect().bottom - Math.max(height, document.documentElement.scrollHeight))).toBeLessThanOrEqual(PIXEL_TOLERANCE);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  expect(paper()).toContain('linear-gradient');
});

it('stands in the picture half of sign-in, beside a plain form', async () => {
  await page.viewport(...VIEWPORTS[0]);
  await open('/sign-in', false);

  expect(skylines()).toHaveLength(1);
  expect(skylines()[0]!.closest('.entry-art')).not.toBeNull();
  expect(Math.abs(skylines()[0]!.getBoundingClientRect().bottom - VIEWPORTS[0][1])).toBeLessThanOrEqual(PIXEL_TOLERANCE);
  expect(paper()).toBe('none');
});

it('puts the advisor’s loose conversation on grid paper, without the skyline', async () => {
  await page.viewport(...VIEWPORTS[0]);
  await open('/advisor');

  expect(skylines()).toHaveLength(0);
  expect(paper()).toContain('linear-gradient');
  expect(paperGrid()).toContain('56px 56px');
  expect(paperGrid()).toContain('14px 14px');
});

it('is not printed', async () => {
  await page.viewport(...VIEWPORTS[0]);
  await open('/plans');
  await emulatePrint(true);

  expect(getComputedStyle(skylines()[0]!).display).toBe('none');
  expect(paper()).toBe('none');
});

it.runIf(browserForcesColours)('is not drawn in forced colours', async () => {
  await page.viewport(...VIEWPORTS[0]);
  await open('/plans');
  await forceColours(true);

  expect(getComputedStyle(skylines()[0]!.querySelector('.ink')!).display).toBe('none');
  expect(paper()).toBe('none');
});

it.runIf(PerformanceObserver.supportedEntryTypes.includes(LAYOUT_SHIFT)).each(VIEWPORTS)('never shifts while a page loads at %i × %i', async (width, height) => {
  await page.viewport(width, height);
  const moved: (Node | null)[] = [];
  const observer = new PerformanceObserver((list) => {
    for (const shift of list.getEntries() as LayoutShift[]) moved.push(...shift.sources.map(({ node }) => node));
  });
  observer.observe({ type: LAYOUT_SHIFT });
  await open('/dashboard');
  await onScreen(() => expect(document.querySelector('#main .sk')).not.toBeNull());
  expect(getComputedStyle(skylines()[0]!).visibility).toBe('hidden');

  await dashboardDrawn();
  await vi.waitFor(() => expect(getComputedStyle(skylines()[0]!).visibility).toBe('visible'), { timeout: 10_000 });
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  observer.disconnect();

  expect(moved.filter((node) => node instanceof Element && node.closest('.skyline'))).toEqual([]);
});
