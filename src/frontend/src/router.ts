import { getActivePinia } from 'pinia';
import { shallowRef } from 'vue';
import {
  createRouter,
  createWebHistory,
  isNavigationFailure,
  NavigationFailureType,
  type NavigationGuardReturn,
  type RouteLocationNormalized,
  type RouteRecordRaw,
  type Router,
  type RouterHistory,
  type RouterScrollBehavior,
  START_LOCATION,
} from 'vue-router';
import { accountRoutes } from './account/routes.js';
import { adminRoutes } from './admin/routes.js';
import { advisorRoutes } from './advisor/routes.js';
import { awaitedLater, reportFailure } from './async-load.js';
import { auditRoutes } from './audit/routes.js';
import { afterSignIn, HOME_SIGNED_IN, isSameSitePath } from './auth/redirect.js';
import { authRoutes } from './auth/routes.js';
import { useAuth } from './auth/store.js';
import { readStored, writeStored } from './browser-storage.js';
import { calendarRoutes } from './calendar/routes.js';
import { dashboardRoutes } from './dashboard/routes.js';
import { explorerRoutes } from './explorer/routes.js';
import { guideRoutes } from './guides/routes.js';
import { useMessages } from './locale.js';
import { notificationRoutes } from './notifications/routes.js';
import { onboardingRoutes } from './onboarding/routes.js';
import { useOnboarding } from './onboarding/store.js';
import { loadPageCode, pageCodeIsLoading } from './page-code.js';
import { planRoutes } from './plans/routes.js';
import { privacyRoutes } from './privacy/routes.js';
import { SHELL_MESSAGES } from './shell/messages.js';
import { animatePageChange } from './shell/page-change.js';
import { MAIN_ID } from './shell/skip.js';
import { useToast } from './shell/toast.js';
import { sharingRoutes } from './sharing/routes.js';
import { transcriptRoutes } from './transcript/routes.js';
import { homeRoutes } from './views/routes.js';

export const routes: RouteRecordRaw[] = [
  ...homeRoutes,
  ...authRoutes,
  ...onboardingRoutes,
  ...dashboardRoutes,
  ...calendarRoutes,
  ...notificationRoutes,
  ...auditRoutes,
  ...transcriptRoutes,
  ...explorerRoutes,
  ...planRoutes,
  ...advisorRoutes,
  ...guideRoutes,
  ...sharingRoutes,
  ...privacyRoutes,
  ...accountRoutes,
  ...adminRoutes,
  { path: '/:unknown(.*)*', redirect: '/' },
];

const scrollBehavior: RouterScrollBehavior = (to, from, saved) => {
  if (saved) return saved;
  if (to.path === from.path && to.hash === from.hash) return false;
  return to.hash ? { el: to.hash } : { top: 0 };
};

function openedAnotherPage(to: RouteLocationNormalized, from: RouteLocationNormalized): boolean {
  return from !== START_LOCATION && to.path !== from.path;
}

function focusMain(): void {
  document.getElementById(MAIN_ID)?.focus({ preventScroll: true });
}

async function answersTheServerAgreesWith(): Promise<{ finished: boolean }> {
  const onboarding = useOnboarding();
  const saved = await onboarding.load();
  return saved.finished ? saved : onboarding.load({ confirmed: true });
}

async function onboardingFirst(to: RouteLocationNormalized): Promise<NavigationGuardReturn> {
  let finished: boolean;
  try {
    ({ finished } = await answersTheServerAgreesWith());
  } catch (e) {
    reportFailure('Loading the onboarding answers', e);
    return true;
  }
  if (to.name === 'onboarding') {
    if (!finished) return true;
    const next = afterSignIn(to.query.redirect);
    return next.startsWith('/onboarding') ? HOME_SIGNED_IN : next;
  }
  return finished ? true : { name: 'onboarding', query: { redirect: to.fullPath } };
}

function likelyShown(to: RouteLocationNormalized, mayBeSignedIn: boolean): boolean {
  if (to.meta.auth === 'required') return mayBeSignedIn;
  if (to.meta.auth === 'guest') return !mayBeSignedIn;
  return true;
}

function signInFor(to: RouteLocationNormalized) {
  return { name: 'sign-in', query: { redirect: to.fullPath } };
}

function redirectBySession(to: RouteLocationNormalized, signedIn: boolean) {
  if (to.meta.auth === 'required' && !signedIn) return signInFor(to);
  if (to.meta.auth === 'guest' && signedIn) return afterSignIn(to.query.redirect);
  return null;
}

async function waitForPage(page: Promise<unknown> | null, stillAdmitted: () => boolean): Promise<void> {
  try {
    await page;
  } catch (error) {
    if (stillAdmitted()) throw error;
  }
}

const arriving = shallowRef<RouteLocationNormalized | null>(null);

export function arrivingRoute(): RouteLocationNormalized | null {
  return arriving.value;
}

function forgetArrival(ended: RouteLocationNormalized): void {
  if (arriving.value === ended) arriving.value = null;
}

function recordArrivals(router: Router): void {
  router.beforeEach((to) => {
    arriving.value = to;
  });
  router.afterEach(forgetArrival);
  router.onError((_error, to) => forgetArrival(to));
}

export const CHUNK_RELOAD_KEY = 'omnicourse.chunk-reload';

const CHUNK_ERROR_PATTERN =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i;

export function isChunkLoadError(error: unknown): boolean {
  return error instanceof Error && CHUNK_ERROR_PATTERN.test(error.message);
}

const STILL_ON_PAGE_EVENTS = ['pointerdown', 'keydown', 'pageshow'] as const;

let leavingPage = false;

const markLeavingPage = (): void => {
  leavingPage = true;
};

const markStillOnPage = (): void => {
  leavingPage = false;
};

function watchForLeavingPage(): void {
  window.addEventListener('beforeunload', markLeavingPage);
  for (const type of STILL_ON_PAGE_EVENTS) window.addEventListener(type, markStillOnPage, { capture: true, passive: true });
}

export function reloadOnStaleChunk(targetPath: string, reload: (url: string) => void = (url) => window.location.assign(url)): boolean {
  if (leavingPage || !isSameSitePath(targetPath)) return false;
  try {
    if (sessionStorage.getItem(CHUNK_RELOAD_KEY) === targetPath) return false;
    sessionStorage.setItem(CHUNK_RELOAD_KEY, targetPath);
  } catch {
    return false;
  }
  reload(targetPath);
  return true;
}

function currentAddress(): string {
  return `${window.location.pathname}${window.location.search}${window.location.hash}`;
}

export function reloadOnPreloadError(event: Event, reload?: (url: string) => void): void {
  if (pageCodeIsLoading()) return;
  event.preventDefault();
  reloadOnStaleChunk(currentAddress(), reload);
}

const STOPPED_BEFORE_THE_GUARD = NavigationFailureType.aborted | NavigationFailureType.duplicated;

function followPendingNavigation(router: Router): (to: RouteLocationNormalized) => boolean {
  let pending: RouteLocationNormalized | null = null;
  router.beforeEach((to) => {
    pending = to;
  });
  router.afterEach((to, _from, failure) => {
    if (isNavigationFailure(failure, STOPPED_BEFORE_THE_GUARD)) pending = to;
  });
  return (to) => to === pending;
}

export function createAppRouter(
  history: RouterHistory = createWebHistory(),
  onChunkReload?: (url: string) => void,
): Router {
  const router = createRouter({ history, routes, scrollBehavior });
  const isPending = followPendingNavigation(router);
  watchForLeavingPage();
  recordArrivals(router);
  router.beforeEach(async (to, from) => {
    const stillPending = () => isPending(to);
    const auth = getActivePinia() ? useAuth() : null;
    const likely = likelyShown(to, auth?.mayBeSignedIn() ?? false);
    const restoring = auth?.start();
    const page = likely ? awaitedLater(loadPageCode(to)) : null;
    await restoring;
    if (!stillPending()) return true;
    const redirect = redirectBySession(to, auth?.signedIn === true);
    if (redirect !== null) return redirect;

    const requiresAuth = to.meta.auth === 'required';
    const stillAdmitted = () => stillPending() && (!requiresAuth || auth?.signedIn === true);
    const verdict = requiresAuth && to.meta.onboarding !== 'optional' ? await onboardingFirst(to) : true;
    if (verdict === true && stillAdmitted()) await waitForPage(page, stillAdmitted);
    if (!stillPending()) return true;
    if (requiresAuth && !auth?.signedIn) {
      if (from.meta.auth !== 'required') useToast().show(useMessages(SHELL_MESSAGES).value.sessionEnded);
      return signInFor(to);
    }
    return verdict;
  });
  animatePageChange(router, openedAnotherPage);
  router.afterEach((to, from, failure) => {
    if (failure) return;
    if (openedAnotherPage(to, from)) focusMain();
    if (readStored(CHUNK_RELOAD_KEY, 'sessionStorage') === to.fullPath) writeStored(CHUNK_RELOAD_KEY, null, 'sessionStorage');
  });
  router.onError((error, to) => {
    if (isChunkLoadError(error) && isPending(to)) reloadOnStaleChunk(to.fullPath, onChunkReload);
  });
  return router;
}
