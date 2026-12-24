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

export function useAsyncLoad<T>(what: string, load: () => Promise<T>, key: WatchSource = () => null) {
  const status = ref<'loading' | 'loaded' | 'failed'>('loading');
  const data = shallowRef<T | null>(null);
  const error = shallowRef<unknown>(null);
  const newest = newestOnly();

  async function reload(): Promise<void> {
    const isNewest = newest.start();
    status.value = 'loading';
    data.value = null;
    error.value = null;
    try {
      const loaded = await load();
      if (!isNewest()) return;
      data.value = loaded;
      status.value = 'loaded';
    } catch (e) {
      if (!isNewest() || !reportFailure(`Loading ${what}`, e)) return;
      error.value = e;
      status.value = 'failed';
    }
  }

  onScopeDispose(newest.drop);
  watch(key, reload, { immediate: true });
  return { status, data, error, reload };
}
