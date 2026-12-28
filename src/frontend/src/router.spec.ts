import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { defineComponent, h, onMounted, ref } from 'vue';
import {
  createMemoryHistory,
  isNavigationFailure,
  NavigationFailureType,
  onBeforeRouteLeave,
  RouterLink,
  RouterView,
  type RouteComponent,
  type RouteMeta,
  type Router,
} from 'vue-router';
import { SESSION_ACCOUNT_KEY, SESSION_STORAGE_KEY } from './auth/store.js';
import { authResult, user } from './auth/testing/fixtures.js';
import {
  arrivingRoute,
  CHUNK_RELOAD_KEY,
  createAppRouter,
  isChunkLoadError,
  reloadOnPreloadError,
  reloadOnStaleChunk,
} from './router.js';
import { NOT_STARTED, type Onboarding } from './onboarding/api.js';
import { onboarding } from './onboarding/testing/fixtures.js';
import { mockApi, status } from './testing/fetch.js';
import { MAIN_ID } from './shell/skip.js';
import { useToast } from './shell/toast.js';
import { setup } from './testing/signed-in.js';

const PRIVATE_PAGE: RouteMeta = { auth: 'required', onboarding: 'optional' };

const staleChunk = (asset = 'Dashboard-123.js') => new TypeError(`Failed to fetch dynamically imported module: https://omnicourses.lamter.cc/assets/${asset}`);

function viewLoading() {
  let fail: (error: Error) => void = () => {};
  let loadStarted: () => void = () => {};
  const requested = new Promise<void>((started) => (loadStarted = started));
  const load = () =>
    new Promise<RouteComponent>((_, reject) => {
      fail = reject;
      loadStarted();
    });
  return { load, requested, fail: (error: Error) => fail(error) };
}

function routeLoading(router: Router, path: string, meta: RouteMeta = {}) {
  const view = viewLoading();
  router.addRoute({ path, meta, component: view.load });
  return view;
}

function dispatchPreloadError(error: Error): Event {
  const event = Object.assign(new Event('vite:preloadError', { cancelable: true }), { payload: error });
  window.dispatchEvent(event);
  return event;
}

function builtByVite(load: () => Promise<RouteComponent>): () => Promise<RouteComponent> {
  const resolvesNothingOncePrevented = () =>
    load().catch((error: Error) => {
      if (!dispatchPreloadError(error).defaultPrevented) throw error;
    });
  return resolvesNothingOncePrevented as () => Promise<RouteComponent>;
}

describe('router guard (issue #13)', () => {
  beforeEach(() => {
    window.dispatchEvent(new Event('pointerdown'));
  });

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

  async function reloadDashboardWith(savedAnswers: Onboarding, routes: Record<string, unknown>) {
    vi.useFakeTimers();
    onTestFinished(() => void vi.useRealTimers());
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-saved');
    sessionStorage.setItem(SESSION_ACCOUNT_KEY, JSON.stringify({ user: user(), onboarding: savedAnswers }));
    const fetch = mockApi(routes);
    setActivePinia(createPinia());
    const router = createAppRouter(createMemoryHistory());
    await router.push('/dashboard');
    return { shown: router.currentRoute.value.fullPath, fetch };
  }

  it('opens the page after a reload from the saved account, before any answer from the API', async () => {
    const { shown, fetch } = await reloadDashboardWith(onboarding(), {});
    expect(shown).toBe('/dashboard');
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ['opens onboarding when the API agrees that the answers are not finished', NOT_STARTED, '/onboarding?redirect=/dashboard'],
    ['opens the page when the answers were finished on another device', onboarding(), '/dashboard'],
  ])('asks the API before it trusts a saved account that has not finished onboarding: %s', async (_, known, expected) => {
    const { shown, fetch } = await reloadDashboardWith(NOT_STARTED, { 'GET /users/me/onboarding': known });
    expect(shown).toBe(expected);
    expect(fetch).toHaveBeenCalledTimes(1);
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

  it("gives every route at most one view, so the guard follows each view's code until it has settled", () => {
    const router = createAppRouter(createMemoryHistory());
    for (const record of router.getRoutes()) {
      expect(Object.keys(record.components ?? {}).length, `route ${String(record.name ?? record.path)}`).toBeLessThanOrEqual(1);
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
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBe('/stale-chunk-test');

    expect(isChunkLoadError(new Error('regular component failure'))).toBe(false);
    expect(reloadOnStaleChunk('/guides?lang=en', (url) => reloads.push(url))).toBe(true);
    expect(reloads.at(-1)).toBe('/guides?lang=en');
  });

  it('keeps a stale chunk retry recorded until the target route opens successfully', async () => {
    const router = createAppRouter(createMemoryHistory());
    const path = '/guides?lang=en';
    sessionStorage.setItem(CHUNK_RELOAD_KEY, path);

    const removeGuard = router.beforeEach(() => false);
    await router.push(path);
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBe(path);

    removeGuard();
    await router.push(path);
    expect(router.currentRoute.value.fullPath).toBe(path);
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBeNull();
  });

  it.each(['//evil.example/x', '/\\evil.example/x', '/\t/evil.example/x', '/\n/evil.example/x'])('never reloads to another site when a stale chunk fails on the path %s', (path) => {
    const reloads: string[] = [];
    expect(reloadOnStaleChunk(path, (url) => reloads.push(url))).toBe(false);
    expect(reloads).toEqual([]);
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBeNull();
  });

  describe('a chunk that fails because the student is leaving the page (#402)', () => {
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
    setActivePinia(createPinia());
  });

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

  it('opens a page under a parent route that redirects, and loads the page once', async () => {
    const router = createAppRouter(createMemoryHistory());
    const load = vi.fn(async () => ({ render: () => null }));
    router.addRoute({ path: '/zz-parent', redirect: '/zz-parent/child', children: [{ path: 'child', component: load }] });

    await router.push('/zz-parent/child');

    expect(router.currentRoute.value.fullPath).toBe('/zz-parent/child');
    expect(load).toHaveBeenCalledTimes(1);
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

  it('never reloads the address of a navigation a newer one replaced, when its page fails after the newer one opened', async () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-old');
    let refreshed: (answer: Response) => void = () => {};
    mockApi({ 'POST /auth/refresh': () => new Promise<Response>((resolve) => (refreshed = resolve)) });
    const reloads: string[] = [];
    const router = createAppRouter(createMemoryHistory(), (url) => reloads.push(url));
    const errors = vi.fn();
    router.onError(errors);
    const replacedPage = routeLoading(router, '/zz-a', PRIVATE_PAGE);
    lazyRoute(router, '/zz-b', 'required');

    const replaced = router.push('/zz-a');
    await replacedPage.requested;
    const newer = router.push('/zz-b');
    refreshed(Response.json(authResult()));
    await newer;
    replacedPage.fail(staleChunk('A-123.js'));
    const outcome = await replaced.catch((error: unknown) => error);

    expect(reloads).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
    expect(isNavigationFailure(outcome, NavigationFailureType.cancelled)).toBe(true);
    expect(router.currentRoute.value.fullPath).toBe('/zz-b');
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

describe('a page whose code fails after a navigation that never reached the guard replaced it', () => {
  const Page = defineComponent({ render: () => h('h1', 'Page') });
  const reloads: string[] = [];

  beforeEach(() => {
    setActivePinia(createPinia());
    window.dispatchEvent(new Event('pointerdown'));
    reloads.length = 0;
  });

  function routerWithPage(path: string): Router {
    const router = createAppRouter(createMemoryHistory(), (url) => reloads.push(url));
    router.addRoute({ path, component: Page });
    return router;
  }

  it.each([
    ['the page the student is on', '/zz-home'],
    ['an old address that redirects to the page the student is on', '/zz-old-home'],
  ])('never reloads it when the student clicks %s', async (_, clicked) => {
    const router = routerWithPage('/zz-home');
    router.addRoute({ path: '/zz-old-home', redirect: '/zz-home' });
    const errors = vi.fn();
    router.onError(errors);
    const slowPage = routeLoading(router, '/zz-slow');
    await router.push('/zz-home');

    const slow = router.push('/zz-slow');
    await slowPage.requested;
    const again = await router.push(clicked);
    slowPage.fail(staleChunk('Slow-123.js'));
    const outcome = await slow.catch((error: unknown) => error);

    expect(isNavigationFailure(again, NavigationFailureType.duplicated)).toBe(true);
    expect(reloads).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
    expect(isNavigationFailure(outcome, NavigationFailureType.cancelled)).toBe(true);
    expect(router.currentRoute.value.fullPath).toBe('/zz-home');
  });

  it('never reloads it when the page the student is on refuses to let a newer navigation leave', async () => {
    const router = routerWithPage('/zz-other');
    let mayLeave = true;
    const Editor = defineComponent({
      setup() {
        onBeforeRouteLeave(() => mayLeave);
        return () => h('h1', 'Editor');
      },
    });
    router.addRoute({ path: '/zz-editor', component: Editor });
    const slowPage = routeLoading(router, '/zz-slow');
    await router.push('/zz-editor');
    mount(RouterView, { global: { plugins: [router] } });
    await flushPromises();

    const slow = router.push('/zz-slow');
    await slowPage.requested;
    mayLeave = false;
    const refused = await router.push('/zz-other');
    slowPage.fail(staleChunk('Slow-123.js'));
    const outcome = await slow.catch((error: unknown) => error);

    expect(isNavigationFailure(refused, NavigationFailureType.aborted)).toBe(true);
    expect(reloads).toEqual([]);
    expect(isNavigationFailure(outcome, NavigationFailureType.cancelled)).toBe(true);
    expect(router.currentRoute.value.fullPath).toBe('/zz-editor');
  });

  it('never reloads a page vue-router loads itself once a click on the page the student is on has replaced it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-old');
    mockApi({ 'POST /auth/refresh': status(503) });
    const router = routerWithPage('/zz-home');
    const guestPage = routeLoading(router, '/zz-guest', { auth: 'guest' });
    await router.push('/zz-home');

    const guest = router.push('/zz-guest');
    await guestPage.requested;
    await router.push('/zz-home');
    guestPage.fail(staleChunk('Guest-123.js'));
    await guest.catch(() => undefined);

    expect(reloads).toEqual([]);
    expect(router.currentRoute.value.fullPath).toBe('/zz-home');
  });
});

describe('a page whose code fails in a production build, where Vite reports the failure before the import settles', () => {
  const reloads: string[] = [];
  const reloadOnBuildError = (event: Event) => reloadOnPreloadError(event, (url) => reloads.push(url));

  beforeEach(() => {
    setActivePinia(createPinia());
    window.dispatchEvent(new Event('pointerdown'));
    reloads.length = 0;
    window.addEventListener('vite:preloadError', reloadOnBuildError);
  });
  afterEach(() => {
    window.removeEventListener('vite:preloadError', reloadOnBuildError);
    history.replaceState(null, '', '/');
  });

  function heldRefresh(savedToken: string) {
    sessionStorage.setItem(SESSION_STORAGE_KEY, savedToken);
    let answer: (response: Response) => void = () => {};
    mockApi({ 'POST /auth/refresh': () => new Promise<Response>((resolve) => (answer = resolve)) });
    return { restore: () => answer(Response.json(authResult())), expire: () => answer(new Response(null, { status: 401 })) };
  }

  function builtRoute(router: Router, path: string) {
    const view = viewLoading();
    router.addRoute({ path, meta: PRIVATE_PAGE, component: builtByVite(view.load) });
    return view;
  }

  it('sends a visitor whose saved session expired to sign-in with no reload, though the page failed before the session was checked', async () => {
    const refresh = heldRefresh('zz-expired');
    history.replaceState(null, '', '/zz-private');
    const router = createAppRouter(createMemoryHistory(), (url) => reloads.push(url));
    const page = builtRoute(router, '/zz-private');

    const navigation = router.push('/zz-private');
    await page.requested;
    page.fail(staleChunk('Private-123.js'));
    await flushPromises();
    refresh.expire();
    await navigation;

    expect(reloads).toEqual([]);
    expect(router.currentRoute.value.name).toBe('sign-in');
  });

  it('reloads once, to the page asked for, when its code fails for a student whose session is restored', async () => {
    const refresh = heldRefresh('zz-old');
    history.replaceState(null, '', '/zz-from');
    const router = createAppRouter(createMemoryHistory(), (url) => reloads.push(url));
    const page = builtRoute(router, '/zz-private');

    const navigation = router.push('/zz-private');
    await page.requested;
    page.fail(staleChunk('Private-123.js'));
    refresh.restore();

    await expect(navigation).rejects.toThrow(/Failed to fetch dynamically imported module/);
    expect(reloads).toEqual(['/zz-private']);
  });

  it('never reloads for a navigation a newer one replaced, when its page fails after the newer one opened', async () => {
    const refresh = heldRefresh('zz-old');
    const router = createAppRouter(createMemoryHistory(), (url) => reloads.push(url));
    const replacedPage = builtRoute(router, '/zz-a');
    router.addRoute({ path: '/zz-b', meta: PRIVATE_PAGE, component: async () => ({ render: () => null }) });

    const replaced = router.push('/zz-a');
    await replacedPage.requested;
    const newer = router.push('/zz-b');
    refresh.restore();
    await newer;
    replacedPage.fail(staleChunk('A-123.js'));
    const outcome = await replaced.catch((error: unknown) => error);

    expect(reloads).toEqual([]);
    expect(isNavigationFailure(outcome, NavigationFailureType.cancelled)).toBe(true);
  });

  it('leaves every view of a nested page to the guard until the last one has failed, so an expired session still means no reload', async () => {
    const refresh = heldRefresh('zz-expired');
    const router = createAppRouter(createMemoryHistory(), (url) => reloads.push(url));
    const layout = viewLoading();
    const section = viewLoading();
    router.addRoute({ path: '/zz-nest', meta: PRIVATE_PAGE, component: builtByVite(layout.load), children: [{ path: 'part', component: builtByVite(section.load) }] });

    const navigation = router.push('/zz-nest/part');
    await Promise.all([layout.requested, section.requested]);
    section.fail(staleChunk('Section-123.js'));
    await flushPromises();
    layout.fail(staleChunk('Layout-123.js'));
    await flushPromises();
    refresh.expire();
    await navigation;

    expect(reloads).toEqual([]);
    expect(router.currentRoute.value.name).toBe('sign-in');
  });

  it('still reloads the page the student is on when code fails while no page is loading', () => {
    history.replaceState(null, '', '/zz-here?tab=2#part');

    const event = dispatchPreloadError(staleChunk('Chart-123.js'));

    expect(event.defaultPrevented).toBe(true);
    expect(reloads).toEqual(['/zz-here?tab=2#part']);
  });

  it('reloads on such a failure again once the page the guard was loading has failed and been left', async () => {
    const refresh = heldRefresh('zz-expired');
    const router = createAppRouter(createMemoryHistory(), (url) => reloads.push(url));
    const page = builtRoute(router, '/zz-private');
    const navigation = router.push('/zz-private');
    await page.requested;
    page.fail(staleChunk('Private-123.js'));
    refresh.expire();
    await navigation;
    history.replaceState(null, '', '/sign-in');

    dispatchPreloadError(staleChunk('Chart-123.js'));

    expect(reloads).toEqual(['/sign-in']);
  });
});

describe('the page being opened', () => {
  beforeEach(() => {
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

  it('returns to sign-in when the session expires during onboarding lookup from a public page (#784)', async () => {
    const { router } = await setup('/guides', { onboarded: null });
    mockApi({ 'GET /users/me/onboarding': status(401) });
    const destination = '/explorer?tab=graph#courses';

    await router.push(destination);

    expect(router.currentRoute.value.name).toBe('sign-in');
    expect(router.currentRoute.value.query.redirect).toBe(destination);
    expect(useToast().message).toBe('Phiên đăng nhập đã kết thúc. Hãy đăng nhập lại.');
  });

  it('leaves a newer public navigation in place when onboarding no longer has a session', async () => {
    const { router } = await setup('/guides', { onboarded: null });
    let respond!: (answer: Response) => void;
    mockApi({ 'GET /users/me/onboarding': () => new Promise<Response>((resolve) => (respond = resolve)) });

    const opening = router.push('/explorer');
    await flushPromises();
    await router.push('/privacy');
    respond(new Response(null, { status: 401 }));
    await opening;

    expect(router.currentRoute.value.path).toBe('/privacy');
    expect(useToast().message).toBe('');
  });

  it('leaves signed-out visitors to the sign-in guard', async () => {
    const fetch = mockApi({});
    expect((await setup('/explorer', { signedIn: false, onboarded: null })).router.currentRoute.value.name).toBe('sign-in');
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('focus after an in-app link (WCAG 2.4.3)', () => {
  const Page = defineComponent({ render: () => h('h1', 'Page') });
  const FocusesItself = defineComponent({
    setup() {
      const input = ref<HTMLInputElement | null>(null);
      onMounted(() => input.value?.focus());
      return () => h('input', { ref: input, 'data-test': 'own-control' });
    },
  });
  const Host = defineComponent({
    render: () => h('div', [h(RouterLink, { to: '/second', 'data-test': 'link' }, () => 'Second'), h('main', { id: MAIN_ID, tabindex: -1 }, [h(RouterView)])]),
  });
  let wrapper: VueWrapper | undefined;

  async function render(path: string): Promise<{ router: Router; link: HTMLElement }> {
    setActivePinia(createPinia());
    const router = createAppRouter(createMemoryHistory());
    for (const name of ['first', 'second']) router.addRoute({ path: `/${name}`, name, component: Page });
    router.addRoute({ path: '/own-focus', name: 'own-focus', component: FocusesItself });
    await router.push(path);
    await router.isReady();
    wrapper = mount(Host, { global: { plugins: [router] }, attachTo: document.body });
    await flushPromises();
    const link = wrapper.get<HTMLElement>('[data-test="link"]').element;
    link.focus();
    return { router, link };
  }

  beforeEach(() => {
    mockApi({});
  });

  it('moves focus to the main region when a link opens another page', async () => {
    const { link } = await render('/first');
    await wrapper!.get('[data-test="link"]').trigger('click');
    await flushPromises();
    expect(document.activeElement).not.toBe(link);
    expect(document.activeElement?.id).toBe(MAIN_ID);
  });

  it('leaves focus alone on the first page of the visit', async () => {
    const before = document.activeElement;
    await render('/first');
    expect(before?.id).not.toBe(MAIN_ID);
    expect(document.activeElement?.id).not.toBe(MAIN_ID);
  });

  it.each(['/first?tab=2', '/first#part'])('leaves focus on the control when only the query or hash changes (%s)', async (to) => {
    const { router, link } = await render('/first');
    await router.push(to);
    await flushPromises();
    expect(document.activeElement).toBe(link);
  });

  it('lets a page that focuses its own control on mount keep that focus', async () => {
    const { router } = await render('/first');
    await router.push('/own-focus');
    await flushPromises();
    expect(document.activeElement).toBe(wrapper!.get('[data-test="own-control"]').element);
  });
});
