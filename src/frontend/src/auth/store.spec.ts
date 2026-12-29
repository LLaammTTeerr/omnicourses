import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_URL, HttpError } from '../api.js';
import { IDLE_EXCHANGE_RETRIES, QUIET_BEFORE_ROTATION_MS, requestAsUser, sendAsUser, SESSION_ACCOUNT_KEY, SESSION_STORAGE_KEY, useAccountCache, useAuth, type Carried } from './store.js';
import { authResult, FINISHED_ONBOARDING, user } from './testing/fixtures.js';
import { ACCOUNT_STORAGE_KEYS } from '../account-storage.js';
import { loadPageCode } from '../page-code.js';

const fetchMock = () => vi.spyOn(globalThis, 'fetch');

function resetAuthState(): void {
  sessionStorage.clear();
  localStorage.clear();
  setActivePinia(createPinia());
}

describe('auth store (ADR 0002)', () => {
  beforeEach(resetAuthState);

  it('keeps the token in sessionStorage, never localStorage', async () => {
    fetchMock().mockResolvedValue(Response.json(authResult({ token: 'zz-new' })));
    await useAuth().signIn({ email: 'zz@example.com', password: 'zz-password-1' });
    expect(useAuth().token).toBe('zz-new');
    expect(useAuth().signedIn).toBe(true);
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe('zz-new');
    expect(Object.values({ ...localStorage })).not.toContain('zz-new');
  });

  it('starts signed out, without calling the API, when no token is saved', async () => {
    const fetch = fetchMock();
    await useAuth().start();
    expect(useAuth().signedIn).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('exchanges a saved token for a fresh one once per page load', async () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-old');
    const fetch = fetchMock().mockResolvedValue(Response.json(authResult({ token: 'zz-fresh' })));
    const auth = useAuth();
    await Promise.all([auth.start(), auth.start()]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(`${API_URL}/auth/refresh`, expect.objectContaining({ method: 'POST', headers: { Authorization: 'Bearer zz-old' } }));
    expect(auth.token).toBe('zz-fresh');
    expect(auth.user?.displayName).toBe('Sinh viên thử');
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe('zz-fresh');
  });

  it('forgets a saved token the API no longer accepts', async () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-dead');
    fetchMock().mockResolvedValue(new Response(null, { status: 401 }));
    await useAuth().start();
    expect(useAuth().signedIn).toBe(false);
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it.each([
    ['accepts', () => Response.json(authResult()), true],
    ['refuses', () => new Response(null, { status: 401 }), false],
  ])('counts a saved token as a possible session until the API %s it', async (_, answer, afterwards) => {
    expect(useAuth().mayBeSignedIn()).toBe(false);
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-old');
    expect(useAuth().mayBeSignedIn()).toBe(true);
    fetchMock().mockResolvedValue(answer());
    await useAuth().start();
    expect(useAuth().mayBeSignedIn()).toBe(afterwards);
  });

  it('keeps a saved token for the next load when the API cannot be reached, and retries on the next start()', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-maybe');
    const fetch = fetchMock().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce(Response.json(authResult({ token: 'zz-recovered' })));
    const auth = useAuth();
    await auth.start();
    expect(auth.signedIn).toBe(false);
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe('zz-maybe');

    await auth.start();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(auth.signedIn).toBe(true);
    expect(auth.token).toBe('zz-recovered');
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe('zz-recovered');
  });

  it('remembers that a sign-in cancelled a pending deletion (ADR 0004)', async () => {
    fetchMock().mockResolvedValue(Response.json(authResult({ accountRestored: true })));
    await expect(useAuth().signIn({ email: 'zz@example.com', password: 'zz-password-1' })).resolves.toEqual({ accountRestored: true });
  });

  it('signs out on the server and forgets the session here', async () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-old');
    const fetch = fetchMock().mockResolvedValueOnce(Response.json(authResult({ token: 'zz-live' })));
    await useAuth().start();
    fetch.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await useAuth().signOut();
    expect(fetch).toHaveBeenLastCalledWith(`${API_URL}/auth/sign-out`, expect.objectContaining({ method: 'POST', headers: { Authorization: 'Bearer zz-live' } }));
    expect(useAuth().signedIn).toBe(false);
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it('forgets the session even when the server cannot be told', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetch = fetchMock().mockResolvedValueOnce(Response.json(authResult()));
    await useAuth().signIn({ email: 'zz@example.com', password: 'zz-password-1' });
    fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await useAuth().signOut();
    expect(useAuth().signedIn).toBe(false);
  });

  const PLAN_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const leaveAccountData = () => {
    localStorage.setItem(ACCOUNT_STORAGE_KEYS.lastPlan, PLAN_ID);
    localStorage.setItem(ACCOUNT_STORAGE_KEYS.planLocks, JSON.stringify([PLAN_ID]));
  };
  const accountData = () => [localStorage.getItem(ACCOUNT_STORAGE_KEYS.lastPlan), localStorage.getItem(ACCOUNT_STORAGE_KEYS.planLocks)];

  it('forgets the student’s last plan and plan locks on this browser when they sign out', async () => {
    fetchMock().mockResolvedValueOnce(Response.json(authResult({ token: 'zz-live' }))).mockResolvedValueOnce(new Response(null, { status: 204 }));
    await useAuth().signIn({ email: 'zz@example.com', password: 'zz-password-1' });
    leaveAccountData();
    expect(accountData()).toEqual([PLAN_ID, JSON.stringify([PLAN_ID])]);
    await useAuth().signOut();
    expect(accountData()).toEqual([null, null]);
  });

  it('forgets them too when the session ends on a 401, during a call or at page load', async () => {
    fetchMock().mockResolvedValue(Response.json(authResult({ token: 'zz-live' })));
    const auth = useAuth();
    await auth.signIn({ email: 'zz@example.com', password: 'zz-password-1' });
    leaveAccountData();
    await expect(auth.authed(async () => Promise.reject(new HttpError('/x', 401)))).rejects.toThrow('401');
    expect(accountData()).toEqual([null, null]);

    setActivePinia(createPinia());
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-old');
    leaveAccountData();
    fetchMock().mockResolvedValue(new Response(null, { status: 401 }));
    await useAuth().start();
    expect(accountData()).toEqual([null, null]);
  });

  it('signs the student out here when a call answers 401, and passes other errors on', async () => {
    fetchMock().mockResolvedValue(Response.json(authResult({ token: 'zz-live' })));
    const auth = useAuth();
    await auth.signIn({ email: 'zz@example.com', password: 'zz-password-1' });

    await expect(auth.authed(async () => Promise.reject(new HttpError('/x', 403, 'DELETE')))).rejects.toThrow('403');
    expect(auth.signedIn).toBe(true);

    const seen: string[] = [];
    await expect(auth.authed(async (token) => (seen.push(token), Promise.reject(new HttpError('/x', 401))))).rejects.toThrow('401');
    expect(seen).toEqual(['zz-live']);
    expect(auth.signedIn).toBe(false);
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it.each([
    ['signs out the current session', null],
    ['keeps the new session after signing out and back in', 'zz-new'],
  ] as const)('a delayed 401 %s', async (_, replacement) => {
    const fetch = fetchMock().mockResolvedValueOnce(Response.json(authResult({ token: 'zz-live' })));
    const credentials = { email: 'zz@example.com', password: 'zz-password-1' };
    const auth = useAuth();
    await auth.signIn(credentials);

    let rejectResponse!: (error: HttpError) => void;
    const response = new Promise<void>((_, reject) => { rejectResponse = reject; });
    const send = vi.fn(() => response);
    const rejected = expect(auth.authed(send)).rejects.toThrow('401');
    expect(send).toHaveBeenCalledWith('zz-live');
    if (replacement) {
      fetch
        .mockResolvedValueOnce(new Response(null, { status: 204 }))
        .mockResolvedValueOnce(Response.json(authResult({ token: replacement })));
      await auth.signOut();
      await auth.signIn(credentials);
    }

    rejectResponse(new HttpError('/notifications', 401));
    await rejected;
    expect(auth.signedIn).toBe(replacement !== null);
    expect(auth.token).toBe(replacement);
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe(replacement);
  });
});

const NOT_FINISHED: Carried['onboarding'] = { ...FINISHED_ONBOARDING, finished: false };

function saveSession(token: string, account: unknown = { user: user(), onboarding: FINISHED_ONBOARDING }): void {
  sessionStorage.setItem(SESSION_STORAGE_KEY, token);
  sessionStorage.setItem(SESSION_ACCOUNT_KEY, typeof account === 'string' ? account : JSON.stringify(account));
}

const savedAccount = (): unknown => JSON.parse(sessionStorage.getItem(SESSION_ACCOUNT_KEY) ?? 'null');

const refreshCalls = (fetch: ReturnType<typeof fetchMock>) => fetch.mock.calls.filter(([url]) => url === `${API_URL}/auth/refresh`);

describe('auth store: a saved session opens the page before the API confirms it (ADR 0002, 2026-12-28)', () => {
  beforeEach(() => {
    resetAuthState();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('saves the account next to the token at sign-in, in sessionStorage only, and removes both at sign-out', async () => {
    const fetch = fetchMock().mockResolvedValueOnce(Response.json(authResult({ token: 'zz-new', onboarding: NOT_FINISHED })));
    const auth = useAuth();
    await auth.signIn({ email: 'zz@example.com', password: 'zz-password-1' });
    expect(savedAccount()).toEqual({ user: user(), onboarding: NOT_FINISHED, emailVerificationOffered: false });
    expect(JSON.stringify({ ...localStorage })).not.toContain(user().email);

    fetch.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await auth.signOut();
    expect(sessionStorage.getItem(SESSION_ACCOUNT_KEY)).toBeNull();
  });

  it('signs the student in at once from the saved account, without calling the API', async () => {
    saveSession('zz-saved', { user: user({ displayName: 'Saved' }), onboarding: NOT_FINISHED, emailVerificationOffered: false });
    const fetch = fetchMock();
    const auth = useAuth();
    await auth.start();
    expect(auth.signedIn).toBe(true);
    expect(auth.token).toBe('zz-saved');
    expect(auth.user?.displayName).toBe('Saved');
    expect(auth.carried).toEqual({ onboarding: NOT_FINISHED, emailVerificationOffered: false });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ['is missing', null],
    ['is not JSON', '{'],
    ['has no user', { onboarding: FINISHED_ONBOARDING }],
    ['has no onboarding answers', { user: user() }],
  ])('asks the API first, as before, when the saved account %s', async (_, account) => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-old');
    if (account !== null) saveSession('zz-old', account);
    const fetch = fetchMock().mockResolvedValue(Response.json(authResult({ token: 'zz-fresh' })));
    const auth = useAuth();
    await auth.start();
    expect(refreshCalls(fetch)).toHaveLength(1);
    expect(auth.token).toBe('zz-fresh');
  });

  it('exchanges the saved token once the page has made no call for a while, and takes the answers that come with it', async () => {
    saveSession('zz-saved', { user: user(), onboarding: NOT_FINISHED });
    const fetch = fetchMock().mockResolvedValue(Response.json(authResult({ token: 'zz-fresh' })));
    const auth = useAuth();
    await auth.start();

    await vi.advanceTimersByTimeAsync(QUIET_BEFORE_ROTATION_MS - 1);
    expect(fetch).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(fetch).toHaveBeenCalledWith(`${API_URL}/auth/refresh`, expect.objectContaining({ method: 'POST', headers: { Authorization: 'Bearer zz-saved' } }));
    expect(auth.token).toBe('zz-fresh');
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe('zz-fresh');
    expect(auth.carried).toEqual({ onboarding: FINISHED_ONBOARDING, emailVerificationOffered: false });
    expect(savedAccount()).toEqual({ user: user(), onboarding: FINISHED_ONBOARDING, emailVerificationOffered: false });

    await vi.advanceTimersByTimeAsync(10 * QUIET_BEFORE_ROTATION_MS);
    expect(refreshCalls(fetch)).toHaveLength(1);
  });

  it('does not exchange the token while a call is out, and waits a quiet moment after the last one', async () => {
    saveSession('zz-saved');
    const fetch = fetchMock().mockResolvedValue(Response.json(authResult({ token: 'zz-fresh' })));
    const auth = useAuth();
    await auth.start();
    let answer!: () => void;
    const slow = auth.authed(() => new Promise<void>((resolve) => { answer = resolve; }));

    await vi.advanceTimersByTimeAsync(5 * QUIET_BEFORE_ROTATION_MS);
    expect(fetch).not.toHaveBeenCalled();
    answer();
    await slow;
    await vi.advanceTimersByTimeAsync(QUIET_BEFORE_ROTATION_MS - 1);
    expect(fetch).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(refreshCalls(fetch)).toHaveLength(1);
  });

  it('holds a call that starts during the exchange and sends it with the new token', async () => {
    saveSession('zz-saved');
    let answerRefresh!: (response: Response) => void;
    fetchMock().mockImplementation(() => new Promise<Response>((resolve) => { answerRefresh = resolve; }));
    const auth = useAuth();
    await auth.start();
    await vi.advanceTimersByTimeAsync(QUIET_BEFORE_ROTATION_MS);

    const send = vi.fn(async (token: string) => token);
    const sent = auth.authed(send);
    await vi.advanceTimersByTimeAsync(0);
    expect(send).not.toHaveBeenCalled();
    answerRefresh(Response.json(authResult({ token: 'zz-fresh' })));
    await expect(sent).resolves.toBe('zz-fresh');
  });

  it('exchanges the token and repeats the call when the API refuses the saved token, as after a reload during an exchange', async () => {
    saveSession('zz-previous');
    const fetch = fetchMock().mockResolvedValue(Response.json(authResult({ token: 'zz-fresh' })));
    const auth = useAuth();
    await auth.start();
    const send = vi.fn(async (token: string) => (token === 'zz-previous' ? Promise.reject(new HttpError('/plans', 401)) : token));

    await expect(Promise.all([auth.authed(send), auth.authed(send)])).resolves.toEqual(['zz-fresh', 'zz-fresh']);
    expect(refreshCalls(fetch)).toHaveLength(1);
    expect(auth.signedIn).toBe(true);
  });

  it('signs the student out when the API refuses the saved token and the exchange too', async () => {
    saveSession('zz-dead');
    const fetch = fetchMock().mockResolvedValue(new Response(null, { status: 401 }));
    const auth = useAuth();
    await auth.start();
    const send = vi.fn(async () => Promise.reject(new HttpError('/plans', 401)));

    await expect(auth.authed(send)).rejects.toThrow('401');
    expect(send).toHaveBeenCalledTimes(1);
    expect(refreshCalls(fetch)).toHaveLength(1);
    expect(auth.signedIn).toBe(false);
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(sessionStorage.getItem(SESSION_ACCOUNT_KEY)).toBeNull();
  });

  it('repeats a call whose refusal arrives after the exchange has ended, with the new token', async () => {
    saveSession('zz-previous');
    const fetch = fetchMock().mockResolvedValue(Response.json(authResult({ token: 'zz-fresh' })));
    const auth = useAuth();
    await auth.start();
    const answeredAfter = (ms: number) => (token: string) =>
      new Promise<string>((resolve, reject) => setTimeout(() => (token === 'zz-previous' ? reject(new HttpError('/plans', 401)) : resolve(token)), ms));

    const calls = Promise.all([auth.authed(answeredAfter(10)), auth.authed(answeredAfter(300))]);
    await vi.advanceTimersByTimeAsync(700);
    await expect(calls).resolves.toEqual(['zz-fresh', 'zz-fresh']);
    expect(refreshCalls(fetch)).toHaveLength(1);
  });

  it('does not repeat a refused call for the account that signed in meanwhile', async () => {
    saveSession('zz-previous');
    fetchMock().mockResolvedValue(Response.json(authResult({ token: 'zz-other', user: user({ id: '00000000-0000-4000-8000-000000000002' }) })));
    const auth = useAuth();
    await auth.start();
    const send = vi.fn((_token: string) => new Promise<string>((_resolve, reject) => setTimeout(() => reject(new HttpError('/plans', 401)), 300)));

    const refused = expect(auth.authed(send)).rejects.toThrow('401');
    auth.clear();
    await auth.signIn({ email: 'zz-other@example.com', password: 'zz-password-1' });
    await vi.advanceTimersByTimeAsync(300);
    await refused;
    expect(send).toHaveBeenCalledTimes(1);
    expect(auth.token).toBe('zz-other');
  });

  it('keeps the session when the API refuses the saved token and the exchange cannot be reached, and fails the call with that error', async () => {
    saveSession('zz-previous');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fetchMock().mockRejectedValue(new TypeError('Failed to fetch'));
    const auth = useAuth();
    await auth.start();

    await expect(auth.authed(async () => Promise.reject(new HttpError('/plans', 401)))).rejects.toThrow('Failed to fetch');
    expect(auth.signedIn).toBe(true);
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe('zz-previous');
    expect(savedAccount()).not.toBeNull();
  });

  it('tries a lost exchange again while the page is idle, a few times and further apart, then waits for the next call', async () => {
    saveSession('zz-saved');
    const failure = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fetch = fetchMock().mockRejectedValue(new TypeError('Failed to fetch'));
    const auth = useAuth();
    await auth.start();

    await vi.advanceTimersByTimeAsync(QUIET_BEFORE_ROTATION_MS);
    expect(refreshCalls(fetch)).toHaveLength(1);
    expect(auth.token).toBe('zz-saved');
    expect(failure).toHaveBeenCalledWith('Renewing the session failed:', expect.any(TypeError));
    await vi.advanceTimersByTimeAsync(2 * QUIET_BEFORE_ROTATION_MS - 1);
    expect(refreshCalls(fetch)).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(refreshCalls(fetch)).toHaveLength(2);

    await vi.advanceTimersByTimeAsync(1000 * QUIET_BEFORE_ROTATION_MS);
    expect(refreshCalls(fetch)).toHaveLength(1 + IDLE_EXCHANGE_RETRIES);

    fetch.mockResolvedValue(Response.json(authResult({ token: 'zz-fresh' })));
    await auth.authed(async () => undefined);
    await vi.advanceTimersByTimeAsync(1000 * QUIET_BEFORE_ROTATION_MS);
    expect(auth.token).toBe('zz-fresh');
    expect(refreshCalls(fetch)).toHaveLength(2 + IDLE_EXCHANGE_RETRIES);
  });

  it('goes back to the short wait once a call has been answered, however many exchanges failed before', async () => {
    saveSession('zz-saved');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fetch = fetchMock().mockRejectedValue(new TypeError('Failed to fetch'));
    const auth = useAuth();
    await auth.start();
    await vi.advanceTimersByTimeAsync(1000 * QUIET_BEFORE_ROTATION_MS);
    const failed = refreshCalls(fetch).length;

    fetch.mockImplementation(async () => Response.json(authResult({ token: 'zz-fresh' })));
    await auth.authed(async () => undefined);
    await vi.advanceTimersByTimeAsync(QUIET_BEFORE_ROTATION_MS);
    expect(refreshCalls(fetch)).toHaveLength(failed + 1);
    expect(auth.unconfirmed).toBe(false);
  });

  it('fails the later of several refused calls with the error of the exchange that has just failed, without another exchange', async () => {
    saveSession('zz-previous');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fetch = fetchMock().mockRejectedValue(new TypeError('Failed to fetch'));
    const auth = useAuth();
    await auth.start();
    const refusedAfter = (ms: number) => () => new Promise<never>((_resolve, reject) => setTimeout(() => reject(new HttpError('/plans', 401)), ms));

    const calls = Promise.allSettled([auth.authed(refusedAfter(10)), auth.authed(refusedAfter(300)), auth.authed(refusedAfter(600))]);
    await vi.advanceTimersByTimeAsync(700);
    expect((await calls).map((call) => (call.status === 'rejected' ? String(call.reason) : 'answered'))).toEqual(Array(3).fill('TypeError: Failed to fetch'));
    expect(refreshCalls(fetch)).toHaveLength(1);
    expect(auth.signedIn).toBe(true);
  });

  it('does not send a call that waited for an exchange for the student who signed in meanwhile', async () => {
    saveSession('zz-saved');
    let answerRefresh!: (response: Response) => void;
    const fetch = fetchMock().mockImplementationOnce(() => new Promise<Response>((resolve) => { answerRefresh = resolve; }));
    const auth = useAuth();
    await auth.start();
    await vi.advanceTimersByTimeAsync(QUIET_BEFORE_ROTATION_MS);
    const send = vi.fn(async (token: string) => token);
    const held = expect(auth.authed(send)).rejects.toThrow('Not signed in');

    auth.clear();
    fetch.mockResolvedValueOnce(Response.json(authResult({ token: 'zz-other', user: user({ id: '00000000-0000-4000-8000-000000000002' }) })));
    await auth.signIn({ email: 'zz-other@example.com', password: 'zz-password-1' });
    answerRefresh(Response.json(authResult({ token: 'zz-fresh' })));
    await held;
    expect(send).not.toHaveBeenCalled();
    expect(auth.token).toBe('zz-other');
  });

  it('owes the next student no exchange when a session ended while its exchange was failing', async () => {
    saveSession('zz-saved');
    let failRefresh!: (reason: Error) => void;
    const fetch = fetchMock().mockImplementationOnce(() => new Promise<Response>((_resolve, reject) => { failRefresh = reject; }));
    const auth = useAuth();
    await auth.start();
    await vi.advanceTimersByTimeAsync(QUIET_BEFORE_ROTATION_MS);

    auth.clear();
    failRefresh(new TypeError('Failed to fetch'));
    fetch.mockImplementation(async () => Response.json(authResult({ token: 'zz-other' })));
    await auth.signIn({ email: 'zz-other@example.com', password: 'zz-password-1' });
    await auth.authed(async () => undefined);
    await vi.advanceTimersByTimeAsync(1000 * QUIET_BEFORE_ROTATION_MS);
    expect(refreshCalls(fetch)).toHaveLength(1);
    expect(auth.token).toBe('zz-other');
  });

  it('does not exchange the token while the code of a page is loading', async () => {
    saveSession('zz-saved');
    const fetch = fetchMock().mockResolvedValue(Response.json(authResult({ token: 'zz-fresh' })));
    let loaded!: (view: object) => void;
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/zz-slow', component: () => new Promise<object>((resolve) => { loaded = resolve; }) }] });
    await useAuth().start();
    void loadPageCode(router.resolve('/zz-slow'));

    await vi.advanceTimersByTimeAsync(5 * QUIET_BEFORE_ROTATION_MS);
    expect(fetch).not.toHaveBeenCalled();
    loaded({ render: () => null });
    await vi.advanceTimersByTimeAsync(QUIET_BEFORE_ROTATION_MS);
    expect(refreshCalls(fetch)).toHaveLength(1);
  });

  it('says the saved account is unconfirmed until the exchange has answered', async () => {
    saveSession('zz-saved');
    fetchMock().mockResolvedValue(Response.json(authResult({ token: 'zz-fresh' })));
    const auth = useAuth();
    expect(auth.unconfirmed).toBe(false);
    await auth.start();
    expect(auth.unconfirmed).toBe(true);
    await vi.advanceTimersByTimeAsync(QUIET_BEFORE_ROTATION_MS);
    expect(auth.unconfirmed).toBe(false);
  });

  it('stays signed out when the session is ended while the exchange is out', async () => {
    saveSession('zz-saved');
    let answerRefresh!: (response: Response) => void;
    const fetch = fetchMock().mockImplementation(() => new Promise<Response>((resolve) => { answerRefresh = resolve; }));
    const auth = useAuth();
    await auth.start();
    await vi.advanceTimersByTimeAsync(QUIET_BEFORE_ROTATION_MS);

    auth.clear();
    answerRefresh(Response.json(authResult({ token: 'zz-fresh' })));
    await vi.advanceTimersByTimeAsync(1000 * QUIET_BEFORE_ROTATION_MS);
    expect(auth.signedIn).toBe(false);
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(sessionStorage.getItem(SESSION_ACCOUNT_KEY)).toBeNull();
    expect(refreshCalls(fetch)).toHaveLength(1);
  });

  it('ends the session the server knows when the saved token was replaced before the sign-out', async () => {
    saveSession('zz-previous');
    const sent: string[] = [];
    fetchMock().mockImplementation(async (url, init) => {
      const bearer = new Headers(init?.headers).get('Authorization');
      sent.push(`${String(url).slice(API_URL.length)} ${bearer}`);
      if (String(url).endsWith('/auth/refresh')) return Response.json(authResult({ token: 'zz-fresh' }));
      return new Response(null, { status: bearer === 'Bearer zz-previous' ? 401 : 204 });
    });
    const auth = useAuth();
    await auth.start();

    await auth.signOut();
    expect(sent).toEqual(['/auth/sign-out Bearer zz-previous', '/auth/refresh Bearer zz-previous', '/auth/sign-out Bearer zz-fresh']);
    expect(auth.signedIn).toBe(false);
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it('does not exchange a confirmed token that the API refuses at sign-out', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fetch = fetchMock().mockResolvedValueOnce(Response.json(authResult({ token: 'zz-new' }))).mockResolvedValue(new Response(null, { status: 401 }));
    const auth = useAuth();
    await auth.signIn({ email: 'zz@example.com', password: 'zz-password-1' });

    await auth.signOut();
    expect(refreshCalls(fetch)).toHaveLength(0);
  });

  it('lets an exchange finish before signing out, so the session the server now knows is the one that ends', async () => {
    saveSession('zz-saved');
    let answerRefresh!: (response: Response) => void;
    const fetch = fetchMock()
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { answerRefresh = resolve; }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const auth = useAuth();
    await auth.start();
    await vi.advanceTimersByTimeAsync(QUIET_BEFORE_ROTATION_MS);

    const signedOut = auth.signOut();
    answerRefresh(Response.json(authResult({ token: 'zz-fresh' })));
    await signedOut;
    expect(fetch).toHaveBeenLastCalledWith(`${API_URL}/auth/sign-out`, expect.objectContaining({ headers: { Authorization: 'Bearer zz-fresh' } }));
    expect(auth.signedIn).toBe(false);
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it('does not exchange the token of a student who signed out first', async () => {
    saveSession('zz-saved');
    const fetch = fetchMock().mockResolvedValue(new Response(null, { status: 204 }));
    const auth = useAuth();
    await auth.start();
    await auth.signOut();
    await vi.advanceTimersByTimeAsync(5 * QUIET_BEFORE_ROTATION_MS);
    expect(refreshCalls(fetch)).toHaveLength(0);
  });

  it('keeps a changed profile in the saved account', async () => {
    saveSession('zz-saved');
    const auth = useAuth();
    await auth.start();
    auth.setUser(user({ displayName: 'Renamed' }));
    expect(savedAccount()).toMatchObject({ user: { displayName: 'Renamed' } });
  });
});

describe('auth store: calls outside the contract', () => {
  beforeEach(resetAuthState);
  afterEach(() => vi.restoreAllMocks());

  it('sends a call as the signed-in student with their token, and signs them out on a 401', async () => {
    const fetch = fetchMock().mockResolvedValueOnce(Response.json(authResult({ token: 'zz-live' }))).mockResolvedValueOnce(Response.json({ ok: true }));
    const auth = useAuth();
    await auth.signIn({ email: 'zz@example.com', password: 'zz-password-1' });

    await expect(requestAsUser('GET', '/x')).resolves.toEqual({ ok: true });
    expect(fetch).toHaveBeenLastCalledWith(`${API_URL}/x`, expect.objectContaining({ method: 'GET', headers: { Authorization: 'Bearer zz-live' } }));

    fetch.mockResolvedValueOnce(new Response(null, { status: 401 }));
    await expect(sendAsUser('GET', '/x')).rejects.toThrow('401');
    expect(auth.signedIn).toBe(false);
  });
});

describe('useAccountCache', () => {
  const OTHER_ID = '00000000-0000-4000-8000-000000000002';

  function signIn(id = user().id) {
    const auth = useAuth();
    auth.token = 'zz-token';
    auth.user = user({ id });
  }

  function deferred() {
    let resolve!: (value: string) => void;
    const promise = new Promise<string>((done) => { resolve = done; });
    return { promise, resolve };
  }

  beforeEach(() => setActivePinia(createPinia()));

  describe('for a value that comes with the session answer', () => {
    const answersWithSession = { read: (carried: Carried) => carried.onboarding, write: (onboarding: Carried['onboarding']) => ({ onboarding }) };

    beforeEach(() => {
      sessionStorage.clear();
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it('has the value at sign-in and after a reload, without loading it', async () => {
      fetchMock().mockResolvedValueOnce(Response.json(authResult({ onboarding: NOT_FINISHED })));
      await useAuth().signIn({ email: 'zz@example.com', password: 'zz-password-1' });
      const fetchValue = vi.fn();
      const cache = useAccountCache(fetchValue, answersWithSession);
      expect(cache.value.value).toEqual(NOT_FINISHED);
      await expect(cache.load()).resolves.toEqual(NOT_FINISHED);

      setActivePinia(createPinia());
      await useAuth().start();
      const reloaded = useAccountCache(fetchValue, answersWithSession);
      expect(reloaded.value.value).toEqual(NOT_FINISHED);
      expect(fetchValue).not.toHaveBeenCalled();
    });

    it('asks the API once for a confirmed value while the value is only the saved copy, and not after the exchange has answered', async () => {
      saveSession('zz-saved', { user: user(), onboarding: NOT_FINISHED });
      fetchMock().mockImplementation(async () => Response.json(authResult({ token: 'zz-fresh' })));
      await useAuth().start();
      const fetchValue = vi.fn().mockResolvedValue(FINISHED_ONBOARDING);
      const cache = useAccountCache(fetchValue, answersWithSession);

      await expect(cache.load()).resolves.toEqual(NOT_FINISHED);
      await expect(cache.load({ confirmed: true })).resolves.toEqual(FINISHED_ONBOARDING);
      await expect(cache.load({ confirmed: true })).resolves.toEqual(FINISHED_ONBOARDING);
      expect(fetchValue).toHaveBeenCalledTimes(1);

      setActivePinia(createPinia());
      saveSession('zz-saved', { user: user(), onboarding: NOT_FINISHED });
      await useAuth().start();
      const afterExchange = useAccountCache(fetchValue, answersWithSession);
      await vi.advanceTimersByTimeAsync(QUIET_BEFORE_ROTATION_MS);
      await expect(afterExchange.load({ confirmed: true })).resolves.toEqual(FINISHED_ONBOARDING);
      expect(fetchValue).toHaveBeenCalledTimes(1);
    });

    it('asks the API for a confirmed value also when the cache existed before the page load read the saved copy', async () => {
      saveSession('zz-saved', { user: user(), onboarding: NOT_FINISHED });
      const fetchValue = vi.fn().mockResolvedValue(FINISHED_ONBOARDING);
      const cache = useAccountCache(fetchValue, answersWithSession);
      await useAuth().start();

      await expect(cache.load({ confirmed: true })).resolves.toEqual(FINISHED_ONBOARDING);
      expect(fetchValue).toHaveBeenCalledTimes(1);
    });

    it('keeps a loaded or replaced value in the saved account, so the next page load starts from it', async () => {
      saveSession('zz-saved', { user: user(), onboarding: NOT_FINISHED });
      await useAuth().start();
      const cache = useAccountCache(vi.fn().mockResolvedValue(FINISHED_ONBOARDING), answersWithSession);

      await cache.load({ fresh: true });
      expect(savedAccount()).toEqual({ user: user(), onboarding: FINISHED_ONBOARDING });
      cache.replace(user().id, NOT_FINISHED);
      expect(savedAccount()).toEqual({ user: user(), onboarding: NOT_FINISHED });
    });

    it('takes the newer value of a later session answer, and of the next student to sign in', async () => {
      saveSession('zz-saved', { user: user(), onboarding: NOT_FINISHED });
      const fetch = fetchMock().mockResolvedValueOnce(Response.json(authResult({ token: 'zz-fresh' })));
      const auth = useAuth();
      await auth.start();
      const cache = useAccountCache(vi.fn(), answersWithSession);
      expect(cache.value.value).toEqual(NOT_FINISHED);

      await expect(auth.authed(async (token) => (token === 'zz-saved' ? Promise.reject(new HttpError('/x', 401)) : token))).resolves.toBe('zz-fresh');
      expect(cache.value.value).toEqual(FINISHED_ONBOARDING);

      fetch.mockResolvedValueOnce(Response.json(authResult({ user: user({ id: OTHER_ID }), onboarding: NOT_FINISHED })));
      await auth.signIn({ email: 'zz-other@example.com', password: 'zz-password-1' });
      expect(cache.value.value).toEqual(NOT_FINISHED);
    });

    it('leaves a cache with no value in the session answer to load as before', async () => {
      fetchMock().mockResolvedValueOnce(Response.json(authResult()));
      await useAuth().signIn({ email: 'zz@example.com', password: 'zz-password-1' });
      const cache = useAccountCache(vi.fn().mockResolvedValue('zz-answers'));
      expect(cache.value.value).toBeNull();
      await expect(cache.load()).resolves.toBe('zz-answers');
      expect(savedAccount()).toEqual({ user: user(), onboarding: FINISHED_ONBOARDING, emailVerificationOffered: false });
    });
  });

  it('loads once per account, and joins a load that is still out', async () => {
    const fetchValue = vi.fn().mockResolvedValue('zz-answers');
    signIn();
    const cache = useAccountCache(fetchValue);
    const [a, b] = await Promise.all([cache.load(), cache.load()]);
    expect([a, b]).toEqual(['zz-answers', 'zz-answers']);
    await cache.load();
    expect(fetchValue).toHaveBeenCalledTimes(1);
    expect(cache.value.value).toBe('zz-answers');
  });

  it('loads again for another account, and never shows one account the value of another', async () => {
    const fetchValue = vi.fn().mockResolvedValueOnce('zz-first').mockResolvedValueOnce('zz-second');
    signIn();
    const cache = useAccountCache(fetchValue);
    await cache.load();
    signIn(OTHER_ID);
    expect(cache.value.value).toBeNull();
    expect(await cache.load()).toBe('zz-second');
    expect(fetchValue).toHaveBeenCalledTimes(2);
  });

  it('keeps only the newest answer when a fresh load overtakes an older one', async () => {
    const older = deferred();
    const newer = deferred();
    signIn();
    const cache = useAccountCache(vi.fn().mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise));
    const first = cache.load();
    const second = cache.load({ fresh: true });
    expect(cache.isLatest(first)).toBe(false);
    expect(cache.isLatest(second)).toBe(true);
    newer.resolve('zz-newer');
    older.resolve('zz-older');
    await Promise.all([first, second]);
    expect(cache.value.value).toBe('zz-newer');
  });

  it('does not let a late answer for one account replace the value of the account now signed in', async () => {
    signIn();
    const cache = useAccountCache(vi.fn());
    signIn(OTHER_ID);
    cache.seed(OTHER_ID, 'zz-other');
    cache.replace(user().id, 'zz-late');
    expect(cache.value.value).toBe('zz-other');
  });

  it('forgets the value and any load that is out', async () => {
    const out = deferred();
    const fetchValue = vi.fn().mockReturnValueOnce(out.promise).mockResolvedValueOnce('zz-again');
    signIn();
    const cache = useAccountCache(fetchValue);
    const first = cache.load();
    useAuth().user = null;
    signIn();
    out.resolve('zz-dropped');
    await first;
    expect(cache.value.value).toBeNull();
    expect(await cache.load()).toBe('zz-again');
  });

  it('refuses to load while signed out', async () => {
    await expect(useAccountCache(vi.fn()).load()).rejects.toThrow('Not signed in');
  });
});
