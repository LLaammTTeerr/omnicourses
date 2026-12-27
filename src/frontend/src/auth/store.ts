import { defineStore } from 'pinia';
import { computed, ref, shallowRef, watch, type ComputedRef } from 'vue';
import { request, send, statusOf, type RequestOptions } from '../api.js';
import { forgetAccountStorage } from '../account-storage.js';
import { readStored, writeStored } from '../browser-storage.js';
import * as api from './api.js';
import type { AuthResult, SignInBody, SignUpBody, User } from './api.js';

export const SESSION_STORAGE_KEY = 'omnicourse.session';

export const useAuth = defineStore('auth', () => {
  const token = ref<string | null>(null);
  const user = shallowRef<User | null>(null);
  const signedIn = computed(() => user.value !== null);
  const restoredNotice = ref(false);
  let started: Promise<void> | null = null;

  function adopt(result: AuthResult): void {
    token.value = result.token;
    user.value = result.user;
    restoredNotice.value = result.accountRestored;
    writeStored(SESSION_STORAGE_KEY, result.token, 'sessionStorage');
  }

  function clear(): void {
    token.value = null;
    user.value = null;
    dismissRestoredNotice();
    writeStored(SESSION_STORAGE_KEY, null, 'sessionStorage');
    forgetAccountStorage();
  }

  function start(): Promise<void> {
    if (signedIn.value) return Promise.resolve();
    started ??= (async () => {
      const saved = readStored(SESSION_STORAGE_KEY, 'sessionStorage');
      if (!saved) return;
      try {
        adopt(await api.refresh(saved));
      } catch (e) {
        if (statusOf(e) === 401) {
          writeStored(SESSION_STORAGE_KEY, null, 'sessionStorage');
          forgetAccountStorage();
        } else {
          started = null;
          console.error('Restoring the session failed:', e);
        }
      }
    })();
    return started;
  }

  function dismissRestoredNotice(): void {
    restoredNotice.value = false;
  }

  function mayBeSignedIn(): boolean {
    return signedIn.value || readStored(SESSION_STORAGE_KEY, 'sessionStorage') !== null;
  }

  async function signIn(body: SignInBody): Promise<{ accountRestored: boolean }> {
    const result = await api.signIn(body);
    adopt(result);
    return { accountRestored: result.accountRestored };
  }

  async function signUp(body: SignUpBody): Promise<void> {
    adopt(await api.signUp(body));
  }

  async function signOut(): Promise<void> {
    const current = token.value;
    clear();
    if (!current) return;
    try {
      await api.signOut(current);
    } catch (e) {
      console.error('Signing out on the server failed:', e);
    }
  }

  function setUser(next: User): void {
    user.value = next;
  }

  async function authed<T>(call: (token: string) => Promise<T>): Promise<T> {
    const current = token.value;
    if (!current) throw new api.SignedOutError();
    try {
      return await call(current);
    } catch (e) {
      if (statusOf(e) === 401 && token.value === current) clear();
      throw e;
    }
  }

  return { token, user, signedIn, restoredNotice, dismissRestoredNotice, start, mayBeSignedIn, signIn, signUp, signOut, clear, setUser, authed };
});

type UserRequestOptions = Omit<RequestOptions, 'token'>;

export function requestAsUser<T>(method: string, path: string, options: UserRequestOptions = {}): Promise<T> {
  return useAuth().authed((token) => request<T>(method, path, { ...options, token }));
}

export function sendAsUser(method: string, path: string, options: UserRequestOptions = {}): Promise<Response> {
  return useAuth().authed((token) => send(method, path, { ...options, token }));
}

interface Owned<T> {
  userId: string;
  value: T;
}

interface AccountCache<T> {
  value: ComputedRef<T | null>;
  load(options?: { fresh?: boolean }): Promise<T>;
  isLatest(load: Promise<T>): boolean;
  replace(userId: string, value: T): void;
  seed(userId: string, value: T): void;
}

function sharedLoad<T>(fetchValue: () => Promise<T>, keep: (userId: string, value: T) => T) {
  let pending: { userId: string; load: Promise<T> } | null = null;
  let latest: Promise<T> | null = null;
  let written: Owned<T> | null = null;

  function start(userId: string): Promise<T> {
    const previousWrite = written;
    const load: Promise<T> = fetchValue().then((loaded) => {
      if (latest === load) return keep(userId, loaded);
      return written !== previousWrite && written?.userId === userId ? written.value : loaded;
    });
    latest = load;
    pending = { userId, load };
    const settle = () => {
      if (pending?.load === load) pending = null;
    };
    load.then(settle, settle);
    return load;
  }

  function drop(): void {
    pending = latest = written = null;
  }

  function replace(userId: string, value: T): void {
    drop();
    written = { userId, value };
    keep(userId, value);
  }

  return {
    start,
    pendingFor: (userId: string) => (pending?.userId === userId ? pending.load : null),
    isLatest: (load: Promise<T>) => load === latest,
    replace,
    drop,
  };
}

export function useAccountCache<T>(fetchValue: () => Promise<T>): AccountCache<T> {
  const auth = useAuth();
  const owned = shallowRef<Owned<T> | null>(null);
  const value = computed(() => (owned.value && owned.value.userId === auth.user?.id ? owned.value.value : null));

  function keep(userId: string, next: T): T {
    if (auth.user?.id === userId) owned.value = { userId, value: next };
    return next;
  }

  const loads = sharedLoad(fetchValue, keep);

  function load({ fresh = false }: { fresh?: boolean } = {}): Promise<T> {
    const userId = auth.user?.id;
    if (!userId) return Promise.reject(new api.SignedOutError());
    if (!fresh && value.value !== null) return Promise.resolve(value.value);
    return (fresh ? null : loads.pendingFor(userId)) ?? loads.start(userId);
  }

  function forget(): void {
    owned.value = null;
    loads.drop();
  }

  watch(() => auth.user?.id, forget, { flush: 'sync' });

  return {
    value,
    load,
    isLatest: loads.isLatest,
    replace: (userId, next) => {
      if (auth.user?.id === userId) loads.replace(userId, next);
    },
    seed: (userId, next) => void (owned.value = { userId, value: next }),
  };
}
