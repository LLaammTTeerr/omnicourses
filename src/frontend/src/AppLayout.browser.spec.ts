import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { defineComponent, h, type App as VueApp } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { createOmniCourseApp } from './app.js';
import { routes } from './router.js';

const VIEWPORTS = [
  [1280, 800],
  [360, 780],
] as const;
const PIXEL_TOLERANCE = 1;
const SHORT_PAGE = 'ZZ short page';
const TALL_PAGE = 'ZZ tall page';
const TALL_HEIGHT = '3000px';
const TallPage = defineComponent({
  render: () => h('div', { 'data-test': 'tall-page', style: { height: TALL_HEIGHT } }, TALL_PAGE),
});
const ShortPage = defineComponent({ render: () => h('p', SHORT_PAGE) });

let app: VueApp | undefined;
let host: HTMLDivElement | undefined;

afterEach(() => {
  app?.unmount();
  host?.remove();
  window.scrollTo(0, 0);
});

function open(component: typeof TallPage | (() => Promise<typeof ShortPage>)) {
  const router = createRouter({ history: createMemoryHistory(), routes });
  router.addRoute({ path: '/', name: 'home', component, meta: { layout: 'public' } });
  host = document.createElement('div');
  document.body.append(host);
  app = createOmniCourseApp(router);
  app.mount(host);
  return router.push('/');
}

const footerBounds = () => document.querySelector('footer.pub-foot')!.getBoundingClientRect();

async function openWhileFirstPageLoads() {
  let resolvePage!: (component: typeof ShortPage) => void;
  let startLoading!: () => void;
  const loading = new Promise<void>((resolve) => { startLoading = resolve; });
  const pendingPage = new Promise<typeof ShortPage>((resolve) => { resolvePage = resolve; });
  const navigation = open(() => {
    startLoading();
    return pendingPage;
  });
  await loading;
  await document.fonts.ready;
  expect(document.querySelector('main')!.textContent).toBe('');
  return { navigation, show: resolvePage };
}

describe('the public footer', () => {
  it.each(VIEWPORTS)('waits for the first page, then stays at the viewport bottom under a short page at %i × %i', async (width, height) => {
    await page.viewport(width, height);
    const first = await openWhileFirstPageLoads();
    expect.soft(document.querySelector('.pub-head'), 'header while loading').not.toBeNull();
    expect.soft(document.querySelector('footer.pub-foot'), 'footer while loading').toBeNull();

    first.show(ShortPage);
    await first.navigation;
    await expect.element(page.getByText(SHORT_PAGE)).toBeVisible();

    expect.soft(Math.abs(footerBounds().bottom - window.innerHeight), 'after loading').toBeLessThanOrEqual(PIXEL_TOLERANCE);
    expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(window.innerHeight + PIXEL_TOLERANCE);
  });

  it.each(VIEWPORTS)('waits for the first page, then sits under a tall page at %i × %i', async (width, height) => {
    await page.viewport(width, height);
    const first = await openWhileFirstPageLoads();
    expect.soft(document.querySelector('.pub-head'), 'header while loading').not.toBeNull();
    expect.soft(document.querySelector('footer.pub-foot'), 'footer while loading').toBeNull();

    first.show(TallPage);
    await first.navigation;
    await expect.element(page.getByText(TALL_PAGE)).toBeVisible();

    const content = document.querySelector('[data-test="tall-page"]')!.getBoundingClientRect();
    expect(footerBounds().top).toBeGreaterThanOrEqual(content.bottom);
  });

  it.each(VIEWPORTS)('follows tall content with a sticky header at %i × %i', async (width, height) => {
    await page.viewport(width, height);
    await open(TallPage);
    const content = document.querySelector('[data-test="tall-page"]')!.getBoundingClientRect();
    expect(footerBounds().top).toBeGreaterThanOrEqual(content.bottom);

    window.scrollTo(0, height);
    await expect.poll(() => window.scrollY).toBe(height);
    const header = document.querySelector('.pub-head')!.getBoundingClientRect();
    expect(Math.abs(header.top)).toBeLessThanOrEqual(PIXEL_TOLERANCE);
  });
});
