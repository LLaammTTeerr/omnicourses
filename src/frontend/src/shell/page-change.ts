import { nextTick } from 'vue';
import type { RouteLocationNormalized, Router } from 'vue-router';

const PAGE_CHANGE_ATTRIBUTE = 'pageChange';

function navigationSettled(router: Router): Promise<void> {
  return new Promise((resolve) => {
    const settle = (): void => {
      stopWatchingEnd();
      stopWatchingErrors();
      void nextTick(resolve);
    };
    const stopWatchingEnd = router.afterEach(settle);
    const stopWatchingErrors = router.onError(settle);
  });
}

export function animatePageChange(router: Router, isPageChange: (to: RouteLocationNormalized, from: RouteLocationNormalized) => boolean): void {
  let newest: ViewTransition | null = null;

  router.beforeResolve((to, from) => {
    if (typeof document.startViewTransition !== 'function' || document.hidden || !isPageChange(to, from)) return;
    const root = document.documentElement;
    return new Promise<void>((letNavigationGoOn) => {
      root.dataset[PAGE_CHANGE_ATTRIBUTE] = '';
      const settled = navigationSettled(router);
      const change = document.startViewTransition(() => {
        letNavigationGoOn();
        return settled;
      });
      newest = change;
      change.ready.catch(() => undefined);
      void change.finished
        .catch(() => undefined)
        .then(() => {
          if (newest === change) delete root.dataset[PAGE_CHANGE_ATTRIBUTE];
        });
    });
  });
}
