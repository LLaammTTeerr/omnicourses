import { createMemoryHistory } from 'vue-router';
import { createAppRouter } from '../router.js';

type LazyComponent = () => Promise<unknown>;

export async function warmRoutes(...names: string[]): Promise<void> {
  const router = createAppRouter(createMemoryHistory());
  const lazy = names.flatMap((name) => router.resolve({ name }).matched.flatMap((record) => Object.values(record.components ?? {})));
  await Promise.all(lazy.filter((component): component is LazyComponent => typeof component === 'function').map((load) => load()));
}
