import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter, type Router } from 'vue-router';
import { animatePageChange } from './page-change.js';

const page = { template: '<p />' };
const movesOn = (to: { path: string }, from: { path: string }) => to.path !== from.path;
const marked = () => 'pageChange' in document.documentElement.dataset;

let captured: () => void;
let ended: () => void;
let changesDrawn: string[];
let router: Router;

function startViewTransition(update: () => Promise<void>) {
  const updateCallbackDone = new Promise<void>((resolve) => (captured = resolve)).then(async () => {
    const before = router.currentRoute.value.path;
    await update();
    changesDrawn.push(`${before} to ${router.currentRoute.value.path}`);
  });
  const finished = new Promise<void>((resolve) => (ended = resolve));
  return { updateCallbackDone, ready: Promise.reject(new Error('skipped')), finished };
}

beforeEach(async () => {
  changesDrawn = [];
  router = createRouter({ history: createMemoryHistory(), routes: ['/a', '/b', '/refused'].map((path) => ({ path, component: page })) });
  animatePageChange(router, movesOn);
  router.beforeEach((to) => to.path !== '/refused');
  await router.push('/a');
  Object.assign(document, { startViewTransition: vi.fn(startViewTransition) });
});
afterEach(() => {
  Reflect.deleteProperty(document, 'startViewTransition');
});

describe('animatePageChange', () => {
  it('draws the old page before the route changes and the new page after it', async () => {
    const arrival = router.push('/b');
    await flushPromises();
    expect([router.currentRoute.value.path, marked()]).toEqual(['/a', true]);
    captured();
    await arrival;
    await flushPromises();
    expect(changesDrawn).toEqual(['/a to /b']);
    ended();
    await flushPromises();
    expect(marked()).toBe(false);
  });

  it('leaves a change of query or hash alone', async () => {
    await router.push('/a?filter=1#row');
    expect(document.startViewTransition).not.toHaveBeenCalled();
  });

  it('leaves a refused page change alone', async () => {
    await router.push('/refused');
    expect(document.startViewTransition).not.toHaveBeenCalled();
    expect(router.currentRoute.value.path).toBe('/a');
  });

  it('changes the page at once where the browser cannot animate it', async () => {
    Reflect.deleteProperty(document, 'startViewTransition');
    await router.push('/b');
    expect([router.currentRoute.value.path, marked()]).toEqual(['/b', false]);
  });
});
