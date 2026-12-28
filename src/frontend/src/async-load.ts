import { computed, onScopeDispose, ref, shallowRef, watch, type WatchSource } from 'vue';
import { statusOf } from './api.js';

export function newestOnly() {
  let latest = 0;
  return {
    start(): () => boolean {
      const call = ++latest;
      return () => call === latest;
    },
    upcoming(): () => boolean {
      const call = latest + 1;
      return () => call === latest;
    },
    drop(): void {
      latest++;
    },
  };
}

export function awaitedLater<T>(promise: Promise<T>): Promise<T> {
  promise.catch(() => undefined);
  return promise;
}

const SIGNED_OUT_STATUS = 401;

export function reportFailure(what: string, e: unknown): boolean {
  if (statusOf(e) === SIGNED_OUT_STATUS || (typeof e === 'object' && e !== null && 'name' in e && e.name === 'AbortError')) return false;
  console.error(`${what} failed:`, e);
  return true;
}

export function useAttempt(failureText: () => string) {
  const busy = ref(false);
  const failed = ref(false);
  const error = computed(() => (failed.value ? failureText() : null));

  function clearError(): void {
    failed.value = false;
  }

  async function run(what: string, action: () => Promise<void>): Promise<boolean> {
    busy.value = true;
    clearError();
    try {
      await action();
      return true;
    } catch (e) {
      failed.value = reportFailure(what, e);
      return false;
    } finally {
      busy.value = false;
    }
  }

  return { busy, error, clearError, run };
}

type OldData = 'kept' | 'dropped with its key' | 'dropped';

export function useAsyncLoad<T>(what: string, load: () => Promise<T>, key: WatchSource = () => null, { oldData = 'kept' }: { oldData?: OldData } = {}) {
  const status = ref<'loading' | 'loaded' | 'failed'>('loading');
  const refreshing = ref(false);
  const data = shallowRef<T | null>(null);
  const error = shallowRef<unknown>(null);
  const newest = newestOnly();

  function startOver(): void {
    status.value = 'loading';
    data.value = null;
  }

  async function run(keepOldData: boolean): Promise<void> {
    const isNewest = newest.start();
    if (!keepOldData || status.value !== 'loaded' || data.value === null) startOver();
    refreshing.value = status.value === 'loaded';
    error.value = null;
    try {
      const loaded = await load();
      if (!isNewest()) return;
      data.value = loaded;
      status.value = 'loaded';
    } catch (e) {
      if (!isNewest() || !reportFailure(`Loading ${what}`, e)) return;
      error.value = e;
      if (!refreshing.value) status.value = 'failed';
    } finally {
      if (isNewest()) refreshing.value = false;
    }
  }

  const reload = (): Promise<void> => run(oldData !== 'dropped');

  onScopeDispose(newest.drop);
  watch(key, () => run(oldData === 'kept'), { immediate: true });
  return { status, refreshing, data, error, reload };
}
