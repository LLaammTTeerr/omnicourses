import { defineStore } from 'pinia';
import { computed, ref, shallowRef, watch, type ComputedRef } from 'vue';
import { request, send, statusOf, type RequestOptions } from '../api.js';
import { forgetAccountStorage } from '../account-storage.js';
import { readStored, writeStored } from '../browser-storage.js';
import { pageCodeIsLoading } from '../page-code.js';
import * as api from './api.js';
import type { AuthResult, SignInBody, SignUpBody, User } from './api.js';

export const SESSION_STORAGE_KEY = 'omnicourse.session';
export const SESSION_ACCOUNT_KEY = 'omnicourse.session-account';
export const QUIET_BEFORE_ROTATION_MS = 1000;
export const IDLE_EXCHANGE_RETRIES = 4;
const RETRY_BACKOFF_FACTOR = 2;

const UNAUTHORIZED = 401;

export type Carried = Pick<AuthResult, 'onboarding' | 'emailVerificationOffered'>;
type SavedAccount = Carried & Pick<AuthResult, 'user'>;

interface ExchangeFailure {
  cause: unknown;
}

interface SessionMark {
  ended: number;
  userId: string | undefined;
  failure: ExchangeFailure | null;
}

function isSavedAccount(value: unknown): value is SavedAccount {
  if (typeof value !== 'object' || value === null) return false;
  const { user, onboarding } = value as Partial<SavedAccount>;
  return typeof user?.id === 'string' && typeof onboarding?.finished === 'boolean';
}

function readSavedAccount(): SavedAccount | null {
  try {
    const parsed: unknown = JSON.parse(readStored(SESSION_ACCOUNT_KEY, 'sessionStorage') ?? 'null');
    return isSavedAccount(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function forgetSavedSession(): void {
  writeStored(SESSION_STORAGE_KEY, null, 'sessionStorage');
  writeStored(SESSION_ACCOUNT_KEY, null, 'sessionStorage');
  forgetAccountStorage();
}

export const useAuth = defineStore('auth', () => {
  const token = ref<string | null>(null);
  const user = shallowRef<User | null>(null);
  const carried = shallowRef<Carried | null>(null);
  const signedIn = computed(() => user.value !== null);
  const restoredNotice = ref(false);
  const sessionsEnded = ref(0);
  const unconfirmed = ref(false);
  let started: Promise<void> | null = null;
  let rotationDue = false;
  let rotating: Promise<ExchangeFailure | null> | null = null;
  let failedExchanges = 0;
  let lastFailure: ExchangeFailure | null = null;
  let callsOut = 0;
  let quietTimer: ReturnType<typeof setTimeout> | undefined;

  function saveAccount(): void {
    const account = user.value && carried.value ? JSON.stringify({ user: user.value, ...carried.value }) : null;
    writeStored(SESSION_ACCOUNT_KEY, account, 'sessionStorage');
  }

  function adopt(result: AuthResult): void {
    unconfirmed.value = false;
    token.value = result.token;
    user.value = result.user;
    carried.value = { onboarding: result.onboarding, emailVerificationOffered: result.emailVerificationOffered };
    restoredNotice.value = result.accountRestored;
    failedExchanges = 0;
    lastFailure = null;
    writeStored(SESSION_STORAGE_KEY, result.token, 'sessionStorage');
    saveAccount();
  }

  function clear(): void {
    sessionsEnded.value += 1;
    rotationDue = false;
    unconfirmed.value = false;
    failedExchanges = 0;
    lastFailure = null;
    rotating = null;
    clearTimeout(quietTimer);
    token.value = null;
    user.value = null;
    carried.value = null;
    dismissRestoredNotice();
    forgetSavedSession();
  }

  function keepForAnotherTry(cause: unknown): ExchangeFailure {
    rotationDue = true;
    failedExchanges += 1;
    lastFailure = { cause };
    console.error('Renewing the session failed:', cause);
    if (failedExchanges <= IDLE_EXCHANGE_RETRIES) rotateWhenQuiet();
    return lastFailure;
  }

  async function exchangeSaved(saved: string): Promise<ExchangeFailure | null> {
    const endedBefore = sessionsEnded.value;
    const sameSession = () => endedBefore === sessionsEnded.value;
    try {
      const result = await api.refresh(saved);
      if (sameSession()) adopt(result);
      return null;
    } catch (e) {
      if (!sameSession()) return null;
      if (statusOf(e) !== UNAUTHORIZED) return keepForAnotherTry(e);
      clear();
      return null;
    }
  }

  function renew(): Promise<ExchangeFailure | null> {
    rotationDue = false;
    clearTimeout(quietTimer);
    const saved = token.value;
    if (!saved) return Promise.resolve(null);
    if (rotating) return rotating;
    const exchange = exchangeSaved(saved).finally(() => {
      if (rotating === exchange) rotating = null;
    });
    rotating = exchange;
    return exchange;
  }

  function rotateWhenQuiet(): void {
    clearTimeout(quietTimer);
    if (!rotationDue) return;
    const wait = QUIET_BEFORE_ROTATION_MS * RETRY_BACKOFF_FACTOR ** Math.min(failedExchanges, IDLE_EXCHANGE_RETRIES);
    quietTimer = setTimeout(() => {
      if (callsOut > 0 || pageCodeIsLoading()) rotateWhenQuiet();
      else void renew();
    }, wait);
  }

  function resume(saved: string, account: SavedAccount): void {
    unconfirmed.value = true;
    token.value = saved;
    user.value = account.user;
    carried.value = { onboarding: account.onboarding, emailVerificationOffered: account.emailVerificationOffered };
    rotationDue = true;
    rotateWhenQuiet();
  }

  async function exchange(saved: string): Promise<void> {
    try {
      adopt(await api.refresh(saved));
    } catch (e) {
      if (statusOf(e) === UNAUTHORIZED) forgetSavedSession();
      else {
        started = null;
        console.error('Restoring the session failed:', e);
      }
    }
  }

  function start(): Promise<void> {
    if (signedIn.value) return Promise.resolve();
    started ??= (async () => {
      const saved = readStored(SESSION_STORAGE_KEY, 'sessionStorage');
      if (!saved) return;
      const account = readSavedAccount();
      if (account) resume(saved, account);
      else await exchange(saved);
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

  async function endOnServer(saved: string, confirmed: boolean): Promise<void> {
    try {
      await api.signOut(saved);
    } catch (e) {
      if (confirmed || statusOf(e) !== UNAUTHORIZED) throw e;
      await api.signOut((await api.refresh(saved)).token);
    }
  }

  async function signOut(): Promise<void> {
    if (rotating) await rotating;
    const current = token.value;
    const confirmed = !unconfirmed.value;
    clear();
    if (!current) return;
    try {
      await endOnServer(current, confirmed);
    } catch (e) {
      console.error('Signing out on the server failed:', e);
    }
  }

  function setUser(next: User): void {
    user.value = next;
    saveAccount();
  }

  function carry(patch: Partial<Carried>): void {
    if (!carried.value) return;
    carried.value = { ...carried.value, ...patch };
    saveAccount();
  }

  function sessionNow(): SessionMark {
    return { ended: sessionsEnded.value, userId: user.value?.id, failure: lastFailure };
  }

  function sameSessionAs(before: SessionMark): boolean {
    return sessionsEnded.value === before.ended && user.value?.id === before.userId;
  }

  function holdsNewToken(refused: string, before: SessionMark): boolean {
    return token.value !== null && token.value !== refused && sameSessionAs(before);
  }

  async function afterRefusal<T>(call: (token: string) => Promise<T>, refused: string, before: SessionMark, refusal: unknown): Promise<T> {
    const failedMeanwhile = !rotating && lastFailure !== before.failure ? lastFailure : null;
    if (failedMeanwhile && token.value === refused) throw failedMeanwhile.cause;
    const renewing = token.value === refused && rotationDue ? renew() : rotating;
    const failure = renewing ? await renewing : null;
    if (failure) throw failure.cause;
    if (holdsNewToken(refused, before)) return authed(call);
    if (token.value === refused) clear();
    throw refusal;
  }

  async function authed<T>(call: (token: string) => Promise<T>): Promise<T> {
    const before = sessionNow();
    if (rotating) await rotating;
    const current = token.value;
    if (!current || !sameSessionAs(before)) throw new api.SignedOutError();
    callsOut += 1;
    try {
      const answer = await call(current);
      failedExchanges = 0;
      return answer;
    } catch (e) {
      if (statusOf(e) !== UNAUTHORIZED) throw e;
      return await afterRefusal(call, current, before, e);
    } finally {
      callsOut -= 1;
      rotateWhenQuiet();
    }
  }

  return { token, user, carried, signedIn, sessionsEnded, unconfirmed, restoredNotice, dismissRestoredNotice, start, mayBeSignedIn, signIn, signUp, signOut, clear, renew, setUser, carry, authed };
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

export interface CarriedWithSession<T> {
  read(carried: Carried): T;
  write(value: T): Partial<Carried>;
}

interface AccountCache<T> {
  value: ComputedRef<T | null>;
  load(options?: { fresh?: boolean; confirmed?: boolean }): Promise<T>;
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

export function useAccountCache<T>(fetchValue: () => Promise<T>, withSession?: CarriedWithSession<T>): AccountCache<T> {
  const auth = useAuth();
  const owned = shallowRef<Owned<T> | null>(null);
  const value = computed(() => (owned.value && owned.value.userId === auth.user?.id ? owned.value.value : null));
  let knownToApi = false;

  function keep(userId: string, next: T): T {
    if (auth.user?.id !== userId) return next;
    owned.value = { userId, value: next };
    knownToApi = true;
    if (withSession) auth.carry(withSession.write(next));
    return next;
  }

  const loads = sharedLoad(fetchValue, keep);

  function load({ fresh = false, confirmed = false }: { fresh?: boolean; confirmed?: boolean } = {}): Promise<T> {
    const userId = auth.user?.id;
    if (!userId) return Promise.reject(new api.SignedOutError());
    const trusted = knownToApi || !confirmed;
    if (!fresh && trusted && value.value !== null) return Promise.resolve(value.value);
    return (fresh ? null : loads.pendingFor(userId)) ?? loads.start(userId);
  }

  function forget(): void {
    owned.value = null;
    knownToApi = false;
    loads.drop();
  }

  function adoptCarried(carried: Carried | null): void {
    const userId = auth.user?.id;
    if (!carried || !userId || !withSession) return;
    const arrived = withSession.read(carried);
    if (owned.value?.userId === userId && owned.value.value === arrived) return;
    loads.drop();
    owned.value = { userId, value: arrived };
    knownToApi = !auth.unconfirmed;
  }

  watch(() => auth.user?.id, forget, { flush: 'sync' });
  watch(() => auth.carried, adoptCarried, { flush: 'sync', immediate: true });

  return {
    value,
    load,
    isLatest: loads.isLatest,
    replace: (userId, next) => {
      if (auth.user?.id === userId) loads.replace(userId, next);
    },
    seed: (userId, next) => {
      owned.value = { userId, value: next };
      knownToApi = true;
    },
  };
}
