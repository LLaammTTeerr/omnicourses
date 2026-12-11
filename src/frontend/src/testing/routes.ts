import { createMemoryHistory, type RouteLocationNamedRaw } from 'vue-router';
import { createAppRouter } from '../router.js';

type LazyComponent = () => Promise<unknown>;

export const WARM_ROUTES_TIMEOUT_MS = 30_000;

export async function warmRoutes(...routes: (string | RouteLocationNamedRaw)[]): Promise<void> {
  const router = createAppRouter(createMemoryHistory());
  const lazy = routes.flatMap((route) =>
    router.resolve(typeof route === 'string' ? { name: route } : route).matched.flatMap((record) => Object.values(record.components ?? {})),
  );
  await Promise.all(lazy.filter((component): component is LazyComponent => typeof component === 'function').map((load) => load()));
}
