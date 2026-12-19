import { afterEach, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import type { App as VueApp } from 'vue';
import type { Router } from 'vue-router';
import { createOmniCourseApp } from './app.js';
import type { Guide, GuideListItem } from './guides/api.js';
import { guideText, listText } from './guides/testing/guide-fixtures.js';
import { createAppRouter } from './router.js';
import { HEALTHY } from './testing/health.js';
import { restoreMocksAfterCheckingCalls } from './testing/fetch.js';

const WHOLE_PIXEL_SCROLL_ROUNDINGS = [Math.floor, Math.round];
const title = (n: string) => `Hướng dẫn thử ${n}`;
const LIST: GuideListItem[] = Array.from({ length: 20 }, (_, i) => {
  const n = String(i + 1).padStart(2, '0');
  return { id: `zz-guide-${n}`, group: 'registration', texts: { vi: listText({ title: title(n) }) } };
});
const guide = (id: string): Guide => ({ id, group: 'registration', texts: { vi: guideText({ title: title(id.slice(-2)) }) } });

const originalUrl = window.location.href;
const originalHistoryState = window.history.state;
let app: VueApp | undefined;
let host: HTMLDivElement | undefined;
let router: Router | undefined;

afterEach(() => {
  app?.unmount();
  host?.remove();
  router?.options.history.destroy();
  window.history.replaceState(originalHistoryState, '', originalUrl);
  window.scrollTo(0, 0);
  localStorage.clear();
  restoreMocksAfterCheckingCalls();
});

async function openApp(path: string): Promise<Router> {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    const id = url.match(/\/guides\/([^/]+)$/)?.[1];
    if (id) return Response.json(guide(decodeURIComponent(id)));
    return Response.json(url.endsWith('/health') ? HEALTHY : { guides: LIST });
  });
  window.history.replaceState(null, '', path);
  router = createAppRouter();
  host = document.createElement('div');
  document.body.append(host);
  app = createOmniCourseApp(router);
  app.mount(host);
  await router.isReady();
  return router;
}

it('goes back to the same place in the guide list after reading a guide', async () => {
  await page.viewport(360, 500);
  await openApp('/guides');
  const search = page.getByRole('searchbox');
  await search.fill('Hướng dẫn');

  const last = page.getByRole('link', { name: 'Hướng dẫn thử 20', exact: true });
  await expect.element(last).toBeInTheDocument();
  last.element().scrollIntoView();
  let scrollYAtClick = Number.NaN;
  window.addEventListener('click', () => (scrollYAtClick = window.scrollY), { capture: true, once: true });

  await last.click();
  expect(scrollYAtClick).toBeGreaterThan(0);
  await expect.element(page.getByRole('heading', { level: 1, name: 'Hướng dẫn thử 20' })).toBeVisible();
  await expect.poll(() => window.scrollY).toBe(0);
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect.element(page.getByRole('link', { name: 'Guides', exact: true }).first()).toBeVisible();
  expect(document.title).toBe('Hướng dẫn thử 20 · OmniCourse');

  window.history.back();
  await expect.element(last).toBeInTheDocument();
  await expect.poll(() => window.scrollY).toBe(scrollYAtClick);
  await expect.element(search).toHaveValue('Hướng dẫn');
  expect(document.title).toBe('School task guides · OmniCourse');
});

it('scrolls to the element a #main address names, as the skip link uses', async () => {
  await page.viewport(360, 500);
  const router = await openApp('/guides');
  const last = page.getByRole('link', { name: 'Hướng dẫn thử 20', exact: true });
  await expect.element(last).toBeInTheDocument();
  last.element().scrollIntoView();
  const main = document.getElementById('main')!;
  expect(main.offsetTop, 'the header sits above the main content').toBeGreaterThan(0);
  expect(window.scrollY).toBeGreaterThan(main.offsetTop);
  const mainTop = main.getBoundingClientRect().top + window.scrollY;

  await router.push({ hash: '#main' });
  await expect.poll(() => window.scrollY).toBeOneOf(WHOLE_PIXEL_SCROLL_ROUNDINGS.map((round) => round(mainTop)));
});

it('names the tab after the home page when the reader goes home from a guide', async () => {
  await openApp('/guides/zz-guide-07');
  await expect.element(page.getByRole('heading', { level: 1, name: 'Hướng dẫn thử 07' })).toBeVisible();
  expect(document.title).toBe('Hướng dẫn thử 07 · OmniCourse');

  await page.getByRole('banner').getByRole('link', { name: 'OmniCourse', exact: true }).click();
  await expect.element(page.getByRole('heading', { level: 1, name: 'Biết chính xác còn thiếu gì để tốt nghiệp.' })).toBeVisible();
  expect(document.title).toBe('OmniCourse');
});
