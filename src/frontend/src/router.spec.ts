import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory } from 'vue-router';
import { SESSION_STORAGE_KEY } from './auth/store.js';
import { authResult } from './auth/testing/fixtures.js';
import { arrivingRoute, CHUNK_RELOAD_KEY, createAppRouter, isChunkLoadError, reloadOnStaleChunk } from './router.js';
import { NOT_STARTED } from './onboarding/api.js';
import { onboarding } from './onboarding/testing/fixtures.js';
import { mockApi, status } from './testing/fetch.js';
import { setup } from './testing/signed-in.js';

describe('router guard (issue #13)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    window.dispatchEvent(new Event('pointerdown'));
  });
  afterEach(() => vi.restoreAllMocks());

  it.each(['/transcript', '/settings'])('sends a signed-out visitor from %s to sign-in, and remembers where they were going', async (path) => {
    const { router } = await setup(`${path}?x=1`, { signedIn: false });
    expect(router.currentRoute.value.name).toBe('sign-in');
    expect(router.currentRoute.value.query.redirect).toBe(`${path}?x=1`);
  });

  it.each(['/', '/guides', '/guides/zz-fresh', '/shared/zz-token', '/privacy', '/sign-in', '/sign-up'])('lets a signed-out visitor open %s', async (path) => {
    const { router } = await setup(path, { signedIn: false });
    expect(router.currentRoute.value.fullPath).toBe(path);
  });

  it('lets a signed-in student open /shared/:token even before onboarding is finished', async () => {
    const { router } = await setup('/shared/zz-token', { signedIn: true, onboarded: null });
    expect(router.currentRoute.value.name).toBe('shared-plan');
    expect(router.currentRoute.value.params.token).toBe('zz-token');
  });

  it('sends a signed-in student away from sign-in, to the redirect or the dashboard', async () => {
    expect((await setup('/sign-in')).router.currentRoute.value.fullPath).toBe('/dashboard');
    expect((await setup('/sign-up?redirect=/settings')).router.currentRoute.value.fullPath).toBe('/settings');
    expect((await setup('/sign-in?redirect=https://example.com')).router.currentRoute.value.fullPath).toBe('/dashboard');
  });

  it('opens a private page after a reload once the saved session is refreshed', async () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-old');
    mockApi({ 'POST /auth/refresh': () => Response.json(authResult()) });
    setActivePinia(createPinia());
    const router = createAppRouter(createMemoryHistory());
    await router.push('/settings');
    expect(router.currentRoute.value.fullPath).toBe('/settings');
  });

  it('sends an unknown address to the home page', async () => {
    const { router } = await setup('/no/such/page', { signedIn: false });
    expect(router.currentRoute.value.fullPath).toBe('/');
  });

  it('loads every feature screen lazily so routes split into chunks', () => {
    const router = createAppRouter(createMemoryHistory());
    const withViews = router.getRoutes().filter((record) => record.components?.default);
    expect(withViews.length).toBeGreaterThanOrEqual(22);
    for (const record of withViews) {
      expect(typeof record.components!.default, `route ${String(record.name ?? record.path)} should be lazy`).toBe('function');
    }
  });

  it('reloads once on a stale lazy-route chunk 404 after a deploy, without looping on repeated failure', async () => {
    const reloads: string[] = [];
    const router = createAppRouter(createMemoryHistory(), (url) => reloads.push(url));
    router.addRoute({
      path: '/stale-chunk-test',
      name: 'stale-chunk-test',
      component: () => Promise.reject(new TypeError('Failed to fetch dynamically imported module: https://omnicourses.lamter.cc/assets/Old-123.js')),
    });

    await expect(router.push('/stale-chunk-test')).rejects.toThrow(/Failed to fetch dynamically imported module/);
    expect(reloads).toEqual(['/stale-chunk-test']);
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBe('/stale-chunk-test');

    await expect(router.push('/stale-chunk-test')).rejects.toThrow(/Failed to fetch dynamically imported module/);
    expect(reloads).toEqual(['/stale-chunk-test']);
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBeNull();

    expect(isChunkLoadError(new Error('regular component failure'))).toBe(false);
    expect(reloadOnStaleChunk('/guides?lang=en', (url) => reloads.push(url))).toBe(true);
    expect(reloads.at(-1)).toBe('/guides?lang=en');
  });

  describe('a chunk that fails because the student is leaving the page (#402)', () => {
    const staleChunk = () => new TypeError('Failed to fetch dynamically imported module: https://omnicourses.lamter.cc/assets/Dashboard-123.js');

    function routeLoading(router: ReturnType<typeof createAppRouter>, path: string) {
      let fail: (error: Error) => void = () => {};
      const requested = new Promise<void>((loadStarted) =>
        router.addRoute({
          path,
          component: () =>
            new Promise((_, reject) => {
              fail = reject;
              loadStarted();
            }),
        }),
      );
      return { requested, fail: (error: Error) => fail(error) };
    }

    it('does not reload, so the page the student asked for opens instead of the old one', async () => {
      const reloads: string[] = [];
      const router = createAppRouter(createMemoryHistory(), (url) => reloads.push(url));
      const loading = routeLoading(router, '/leaving-test');

      const navigation = router.push('/leaving-test');
      await loading.requested;
      window.dispatchEvent(new Event('beforeunload'));
      loading.fail(staleChunk());

      await expect(navigation).rejects.toThrow(/Failed to fetch dynamically imported module/);
      expect(reloads).toEqual([]);
      expect(reloadOnStaleChunk('/onboarding?redirect=/dashboard', (url) => reloads.push(url))).toBe(false);
      expect(reloads).toEqual([]);
      expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBeNull();
    });

    it('does not reload when the screen starts loading only after the page began unloading', async () => {
      const reloads: string[] = [];
      const router = createAppRouter(createMemoryHistory(), (url) => reloads.push(url));
      const loading = routeLoading(router, '/late-test');

      window.dispatchEvent(new Event('beforeunload'));
      const navigation = router.push('/late-test');
      await loading.requested;
      loading.fail(staleChunk());

      await expect(navigation).rejects.toThrow(/Failed to fetch dynamically imported module/);
      expect(reloads).toEqual([]);
    });

    it.each([
      ['presses a pointer', () => new Event('pointerdown')],
      ['presses a key', () => new Event('keydown')],
      ['comes back from the back-forward cache', () => new Event('pageshow')],
    ])('reloads on a stale chunk again once the student %s, since the page was not left after all', async (_, stillHere) => {
      const reloads: string[] = [];
      const router = createAppRouter(createMemoryHistory(), (url) => reloads.push(url));
      const loading = routeLoading(router, '/stayed-test');

      window.dispatchEvent(new Event('beforeunload'));
      window.dispatchEvent(stillHere());
      const navigation = router.push('/stayed-test');
      await loading.requested;
      loading.fail(staleChunk());

      await expect(navigation).rejects.toThrow(/Failed to fetch dynamically imported module/);
      expect(reloads).toEqual(['/stayed-test']);
    });
  });
});

describe('loading a page while the saved session is restored', () => {
  beforeEach(() => {
    sessionStorage.clear();
    setActivePinia(createPinia());
  });
  afterEach(() => vi.restoreAllMocks());

  function lazyRoute(router: ReturnType<typeof createAppRouter>, path: string, auth: 'required' | 'guest') {
    const load = vi.fn(async () => ({ render: () => null }));
    router.addRoute({ path, meta: { auth, onboarding: 'optional' }, component: load });
    return load;
  }

  it('starts loading a private page while the saved session is refreshed, and loads it once', async () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-old');
    let refreshed: (answer: Response) => void = () => {};
    mockApi({ 'POST /auth/refresh': () => new Promise<Response>((resolve) => (refreshed = resolve)) });
    const router = createAppRouter(createMemoryHistory());
    const load = lazyRoute(router, '/zz-private', 'required');

    const navigation = router.push('/zz-private');
    await vi.waitFor(() => expect(load).toHaveBeenCalled());
    refreshed(Response.json(authResult()));
    await navigation;

    expect(router.currentRoute.value.fullPath).toBe('/zz-private');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("asks to restore the session before it starts on the page's code, so the page's files cannot hold the session up", async () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-old');
    const asked: string[] = [];
    mockApi({
      'POST /auth/refresh': () => {
        asked.push('session');
        return Response.json(authResult());
      },
    });
    const router = createAppRouter(createMemoryHistory());
    lazyRoute(router, '/zz-private', 'required').mockImplementation(async () => {
      asked.push('page');
      return { render: () => null };
    });

    await router.push('/zz-private');

    expect(asked).toEqual(['session', 'page']);
  });

  it('does not load a private page for a visitor with no saved session, who goes to sign-in instead', async () => {
    const router = createAppRouter(createMemoryHistory());
    const load = lazyRoute(router, '/zz-private', 'required');

    await router.push('/zz-private');

    expect(router.currentRoute.value.name).toBe('sign-in');
    expect(load).not.toHaveBeenCalled();
  });

  it('sends a visitor whose saved session has expired to sign-in, even when the page they asked for fails to load', async () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-expired');
    mockApi({ 'POST /auth/refresh': status(401) });
    const reloads: string[] = [];
    const router = createAppRouter(createMemoryHistory(), (url) => reloads.push(url));
    router.addRoute({
      path: '/zz-private',
      meta: { auth: 'required', onboarding: 'optional' },
      component: () => Promise.reject(new TypeError('Failed to fetch dynamically imported module: https://omnicourses.lamter.cc/assets/Private-123.js')),
    });

    await router.push('/zz-private');

    expect(router.currentRoute.value.name).toBe('sign-in');
    expect(reloads).toEqual([]);
  });

  it('does not load a guest page for a student whose saved session is restored, who goes on to the app instead', async () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-old');
    mockApi({ 'POST /auth/refresh': () => Response.json(authResult()), 'GET /users/me/onboarding': onboarding() });
    const router = createAppRouter(createMemoryHistory());
    const load = lazyRoute(router, '/zz-guest', 'guest');

    await router.push('/zz-guest');

    expect(router.currentRoute.value.fullPath).toBe('/dashboard');
    expect(load).not.toHaveBeenCalled();
  });
});

describe('the page being opened', () => {
  beforeEach(() => {
    sessionStorage.clear();
    setActivePinia(createPinia());
  });

  it('names the page being opened until it is shown, also when a navigation it cancelled ends first', async () => {
    const router = createAppRouter(createMemoryHistory());
    const page = () => {
      let show: () => void = () => {};
      const component = () => new Promise((resolve) => (show = () => resolve({ render: () => null })));
      return { component, show: () => show() };
    };
    const first = page();
    const later = page();
    router.addRoute({ path: '/zz-first', component: first.component });
    router.addRoute({ path: '/zz-later', component: later.component });

    const cancelled = router.push('/zz-first');
    await vi.waitFor(() => expect(arrivingRoute()?.path).toBe('/zz-first'));
    const opening = router.push('/zz-later');
    await vi.waitFor(() => expect(arrivingRoute()?.path).toBe('/zz-later'));
    first.show();
    await cancelled;
    expect(arrivingRoute()?.path).toBe('/zz-later');

    later.show();
    await opening;
    expect(router.currentRoute.value.path).toBe('/zz-later');
    expect(arrivingRoute()).toBeNull();
  });
});

describe('onboarding comes first (UC-01 A5, A8)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });
  afterEach(() => vi.restoreAllMocks());

  it.each(['/transcript', '/explorer'])('sends a student who has not finished from %s to onboarding, and back after', async (path) => {
    mockApi({ 'GET /users/me/onboarding': NOT_STARTED });
    const { router } = await setup(path, { onboarded: null });
    expect(router.currentRoute.value.name).toBe('onboarding');
    expect(router.currentRoute.value.query.redirect).toBe(path);
  });

  it('keeps settings open, so account controls work before onboarding is finished (A7)', async () => {
    mockApi({ 'GET /users/me/onboarding': NOT_STARTED });
    expect((await setup('/settings', { onboarded: null })).router.currentRoute.value.fullPath).toBe('/settings');
  });

  it('opens onboarding no more once it is finished (step 9)', async () => {
    expect((await setup('/onboarding')).router.currentRoute.value.fullPath).toBe('/dashboard');
    expect((await setup('/onboarding?redirect=/explorer')).router.currentRoute.value.fullPath).toBe('/explorer');
    expect((await setup('/onboarding?redirect=/onboarding')).router.currentRoute.value.fullPath).toBe('/dashboard');
  });

  it('opens a private page right away for a student who has finished', async () => {
    const fetch = mockApi({ 'GET /users/me/onboarding': onboarding() });
    expect((await setup('/explorer', { onboarded: null })).router.currentRoute.value.fullPath).toBe('/explorer');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('never loops when the answers cannot be loaded: the page opens', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockApi({ 'GET /users/me/onboarding': status(503) });
    expect((await setup('/transcript', { onboarded: null })).router.currentRoute.value.fullPath).toBe('/transcript');
  });

  it('leaves signed-out visitors to the sign-in guard', async () => {
    const fetch = mockApi({});
    expect((await setup('/explorer', { signedIn: false, onboarded: null })).router.currentRoute.value.name).toBe('sign-in');
    expect(fetch).not.toHaveBeenCalled();
  });
});
