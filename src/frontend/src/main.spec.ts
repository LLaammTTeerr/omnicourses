import { afterEach, expect, it, vi } from 'vitest';
import { CHUNK_RELOAD_KEY } from './router.js';

vi.mock('./app.js', () => ({
  createOmniCourseApp: () => ({ mount: vi.fn() }),
}));

afterEach(() => {
  sessionStorage.removeItem(CHUNK_RELOAD_KEY);
  vi.unstubAllGlobals();
  vi.resetModules();
});

const path = '/settings?lang=en#profile';

it.each([
  { attempt: 'first failure', alreadyReloaded: false, assignments: [[path]] },
  { attempt: 'failure after reloading', alreadyReloaded: true, assignments: [] },
])('handles failed CSS and JS preloads on the $attempt without losing the retry guard', async ({ alreadyReloaded, assignments }) => {
  const assign = vi.fn();
  const preloadTarget = Object.assign(new EventTarget(), {
    location: Object.assign(new URL(path, window.location.origin), { assign }),
  });
  vi.stubGlobal('window', preloadTarget);
  if (alreadyReloaded) sessionStorage.setItem(CHUNK_RELOAD_KEY, path);
  await import('./main.js');

  for (const message of ['Unable to preload CSS', 'Failed to fetch dynamically imported module']) {
    const failure = Object.assign(new Event('vite:preloadError', { cancelable: true }), { payload: new Error(message) });
    preloadTarget.dispatchEvent(failure);
    expect(failure.defaultPrevented).toBe(true);
  }

  expect(assign.mock.calls).toEqual(assignments);
  expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBe(path);
});
