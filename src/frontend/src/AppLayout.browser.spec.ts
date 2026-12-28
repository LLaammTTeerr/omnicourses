import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { defineComponent, h, type App as VueApp } from 'vue';
import { createMemoryHistory, createRouter, type Router } from 'vue-router';
import { createOmniCourseApp } from './app.js';
import { createAppRouter, routes } from './router.js';
import { CONTENT_ID, MAIN_ID } from './shell/skip.js';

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

function open(
  component: typeof TallPage | (() => Promise<typeof ShortPage>),
  router = createRouter({ history: createMemoryHistory(), routes }),
  layout: 'public' | 'bare' = 'public',
) {
  router.addRoute({ path: '/', name: 'home', component, meta: { layout } });
  host = document.createElement('div');
  document.body.append(host);
  app = createOmniCourseApp(router);
  app.mount(host);
  return router.push('/');
}

const footerBounds = () => document.querySelector('footer.pub-foot')!.getBoundingClientRect();

async function openWhileFirstPageLoads(router?: Router, layout?: 'bare') {
  let resolvePage!: (component: typeof ShortPage) => void;
  let startLoading!: () => void;
  const loading = new Promise<void>((resolve) => { startLoading = resolve; });
  const pendingPage = new Promise<typeof ShortPage>((resolve) => { resolvePage = resolve; });
  const navigation = open(() => {
    startLoading();
    return pendingPage;
  }, router, layout);
  await loading;
  await document.fonts.ready;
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


it('announces the first page load and gives the bare layout a working skip target (#654)', async () => {
  const first = await openWhileFirstPageLoads(createAppRouter(createMemoryHistory()), 'bare');
  const skip = page.getByRole('link', { name: 'Bỏ qua điều hướng' });
  const main = page.getByRole('main');
  try {
    await expect.element(main.getByRole('status').filter({ hasText: 'Đang tải trang…' })).toBeInTheDocument();
    await expect.element(skip).toHaveAttribute('href', `#${MAIN_ID}`);
  } finally {
    first.show(defineComponent({ render: () => h('div', { id: CONTENT_ID, tabindex: -1 }, SHORT_PAGE) }));
    await first.navigation;
  }
  await expect.element(main.getByText(SHORT_PAGE)).toBeVisible();
  await expect.element(skip).toHaveAttribute('href', `#${CONTENT_ID}`);
});
