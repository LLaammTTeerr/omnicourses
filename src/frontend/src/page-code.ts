import { watch } from 'vue';
import { loadRouteLocation, type RouteLocation, type RouteLocationNormalized, type RouteLocationRaw, type Router } from 'vue-router';
import { awaitedLater } from './async-load.js';

let loadsInFlight = 0;

export const pageCodeIsLoading = (): boolean => loadsInFlight > 0;

function loadEachView(to: RouteLocation | RouteLocationNormalized): Promise<unknown>[] {
  return to.matched.filter((record) => !record.redirect).map((record) => loadRouteLocation({ ...to, matched: [record] }));
}

export function loadPageCode(to: RouteLocation | RouteLocationNormalized): Promise<unknown> {
  const views = loadEachView(to);
  loadsInFlight += 1;
  void Promise.allSettled(views).then(() => {
    loadsInFlight -= 1;
  });
  return Promise.all(views);
}

export function loadPageCodeOnceLikely(likely: () => boolean, router: Router, next: () => RouteLocationRaw): void {
  const stop = watch(likely, (now) => {
    if (!now) return;
    stop();
    void awaitedLater(loadPageCode(router.resolve(next())));
  });
}
