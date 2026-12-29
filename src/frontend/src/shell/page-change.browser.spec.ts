import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import type { App } from 'vue';
import { createMemoryHistory } from 'vue-router';
import { createOmniCourseApp } from '../app.js';
import { createAppRouter } from '../router.js';
import { mockApi } from '../testing/fetch.js';
import { MAIN_ID } from './skip.js';

let app: App | undefined;
let host: HTMLDivElement | undefined;

afterEach(() => {
  app?.unmount();
  host?.remove();
});

async function openGuides() {
  mockApi({ 'GET /guides': { guides: [] }, 'GET /health': { status: 'ok' } });
  const router = createAppRouter(createMemoryHistory());
  host = document.createElement('div');
  document.body.append(host);
  app = createOmniCourseApp(router);
  app.mount(host);
  await router.push('/guides');
  return router;
}
const marked = () => 'pageChange' in document.documentElement.dataset;
const pageAnimations = () =>
  document.documentElement.getAnimations({ subtree: true }).filter((animation) => (animation.effect as KeyframeEffect).pseudoElement?.endsWith('(page)'));

describe.runIf('startViewTransition' in document)('a page change', () => {
  it('blurs the old page out, then brings the new one in, with the focus on the new page', async () => {
    const router = await openGuides();
    const start = vi.spyOn(document, 'startViewTransition');
    await router.push('/privacy');
    expect(start).toHaveBeenCalledOnce();
    await start.mock.results[0]!.value.ready;
    expect(pageAnimations().map((animation) => (animation as CSSAnimation).animationName)).toEqual(expect.arrayContaining(['page-leave', 'page-enter']));
    await expect.element(page.getByRole('heading', { level: 1, name: 'Quyền riêng tư' })).toBeVisible();
    expect(document.activeElement?.id).toBe(MAIN_ID);
    await expect.poll(marked).toBe(false);
  });

  it('leaves the page still when only the query changes', async () => {
    const router = await openGuides();
    const start = vi.spyOn(document, 'startViewTransition');
    await router.push({ path: '/guides', query: { q: 'hoc phi' } });
    expect(start).not.toHaveBeenCalled();
    expect(marked()).toBe(false);
  });
});
