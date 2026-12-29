import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { defineComponent, ref } from 'vue';
import { HttpError } from './api.js';
import { awaitedLater, reportFailure, useAsyncLoad, useAttempt } from './async-load.js';
import { SignedOutError } from './auth/api.js';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => ((resolve = res), (reject = rej)));
  return { promise, resolve, reject };
}

describe('useAsyncLoad with a key', () => {
  it('keeps the answer for the current key when an older one arrives late', async () => {
    const key = ref('a');
    const pending = { a: deferred<string>(), b: deferred<string>() };
    let state!: ReturnType<typeof useAsyncLoad<string>>;
    mount(defineComponent({ setup: () => ((state = useAsyncLoad('the item', () => pending[key.value as 'a' | 'b'].promise, key)), () => null) }));

    key.value = 'b';
    await flushPromises();
    pending.b.resolve('answer for b');
    await flushPromises();
    pending.a.resolve('answer for a');
    await flushPromises();

    expect(state.status.value).toBe('loaded');
    expect(state.data.value).toBe('answer for b');
  });

  it('ignores a late failure for an older key', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const key = ref('a');
    const pending = { a: deferred<string>(), b: deferred<string>() };
    let state!: ReturnType<typeof useAsyncLoad<string>>;
    mount(defineComponent({ setup: () => ((state = useAsyncLoad('the item', () => pending[key.value as 'a' | 'b'].promise, key)), () => null) }));

    key.value = 'b';
    await flushPromises();
    pending.b.resolve('answer for b');
    pending.a.reject(new Error('late'));
    await flushPromises();

    expect(state.status.value).toBe('loaded');
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('ignores a load that fails after leaving the page', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const pending = deferred<string>();
    const page = mount(defineComponent({ setup: () => (useAsyncLoad('the degree audit', () => pending.promise), () => null) }));
    page.unmount();
    pending.reject(new TypeError('Cancelled while leaving the page'));
    await flushPromises();
    expect(consoleError).not.toHaveBeenCalled();
  });

  async function afterFailure(failure: unknown) {
    let state!: ReturnType<typeof useAsyncLoad<string>>;
    mount(defineComponent({ setup: () => ((state = useAsyncLoad<string>('the item', () => Promise.reject(failure), ref('a'))), () => null) }));
    await flushPromises();
    return state;
  }

  it('fails with the error, logged once', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failure = new HttpError('/item', 500);
    const { status, error } = await afterFailure(failure);
    expect([status.value, error.value]).toEqual(['failed', failure]);
    expect(consoleError).toHaveBeenCalledExactlyOnceWith('Loading the item failed:', failure);
  });

  it.each([
    ['the server finds the session ended', new HttpError('/item', 401)],
    ['no session is left to send', new SignedOutError()],
  ])('is no failure when %s: the app is on its way to sign-in', async (_, failure) => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { status, error } = await afterFailure(failure);
    expect([status.value, error.value]).toEqual(['loading', null]);
    expect(consoleError).not.toHaveBeenCalled();
  });
});

describe('useAsyncLoad on a reload', () => {
  type Options = Parameters<typeof useAsyncLoad<string>>[3];

  function answersInTurn(options?: Options) {
    const key = ref('a');
    const calls: ReturnType<typeof deferred<string>>[] = [];
    let state!: ReturnType<typeof useAsyncLoad<string>>;
    const load = () => {
      const call = deferred<string>();
      calls.push(call);
      return call.promise;
    };
    mount(defineComponent({ setup: () => ((state = useAsyncLoad('the item', load, key, options)), () => null) }));
    const shown = () => [state.status.value, state.data.value, state.refreshing.value];
    async function answerNewest(value: string) {
      calls.at(-1)!.resolve(value);
      await flushPromises();
    }
    return { key, calls, state, shown, answerNewest };
  }

  it('is loading, not refreshing, the first time', async () => {
    const { shown, answerNewest } = answersInTurn();
    expect(shown()).toEqual(['loading', null, false]);
    await answerNewest('first');
    expect(shown()).toEqual(['loaded', 'first', false]);
  });

  it('keeps the old data until the new data arrives', async () => {
    const { state, shown, answerNewest } = answersInTurn();
    await answerNewest('first');
    void state.reload();
    expect(shown()).toEqual(['loaded', 'first', true]);
    await answerNewest('second');
    expect(shown()).toEqual(['loaded', 'second', false]);
  });

  it('keeps the old data when the reload fails, with the error until the next try', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { calls, state, shown, answerNewest } = answersInTurn();
    await answerNewest('first');
    void state.reload();
    const failure = new HttpError('/item', 500);
    calls.at(-1)!.reject(failure);
    await flushPromises();
    expect(shown()).toEqual(['loaded', 'first', false]);
    expect(state.error.value).toBe(failure);

    void state.reload();
    expect(state.error.value).toBeNull();
  });

  it('stays refreshing until the newest of two reloads answers', async () => {
    const { calls, state, shown, answerNewest } = answersInTurn();
    await answerNewest('first');
    void state.reload();
    void state.reload();
    calls[1]!.resolve('late');
    await flushPromises();
    expect(shown()).toEqual(['loaded', 'first', true]);
    await answerNewest('newest');
    expect(shown()).toEqual(['loaded', 'newest', false]);
  });

  it('starts over after a first load that failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { calls, state, shown } = answersInTurn();
    calls[0]!.reject(new HttpError('/item', 500));
    await flushPromises();
    void state.reload();
    expect(shown()).toEqual(['loading', null, false]);
  });

  it.each([
    [undefined, ['loaded', 'first', true], ['loaded', 'first', true]],
    ['dropped with its key', ['loading', null, false], ['loaded', 'first', true]],
    ['dropped', ['loading', null, false], ['loading', null, false]],
  ] as const)('with old data %s, treats a new key and a reload as told', async (oldData, onNewKey, onReload) => {
    const options = oldData && { oldData };
    const keyed = answersInTurn(options);
    await keyed.answerNewest('first');
    keyed.key.value = 'b';
    await flushPromises();
    expect(keyed.shown()).toEqual(onNewKey);

    const reloaded = answersInTurn(options);
    await reloaded.answerNewest('first');
    void reloaded.state.reload();
    expect(reloaded.shown()).toEqual(onReload);
  });
});

describe('awaitedLater', () => {
  const nextTurn = () => new Promise((resolve) => setTimeout(resolve));

  it('keeps a failure from counting as unhandled before it is awaited, and still rejects where it is awaited', async () => {
    const failure = new Error('synthetic failure');
    const later = awaitedLater(Promise.reject(failure));
    await nextTurn();
    await expect(later).rejects.toBe(failure);
  });
});

describe('reportFailure', () => {
  it('stays silent when the student is signed out', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(reportFailure('Loading the thing', new HttpError('/thing', 401))).toBe(false);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('does not log a cancelled fetch', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(reportFailure('Loading the unread notification count', new DOMException('Cancelled', 'AbortError'))).toBe(false);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('logs any other failure once, under its name', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failure = new HttpError('/thing', 500);
    expect(reportFailure('Loading the thing', failure)).toBe(true);
    expect(consoleError).toHaveBeenCalledExactlyOnceWith('Loading the thing failed:', failure);
  });
});

describe('useAttempt', () => {
  it('is busy while the action runs and leaves no error after a success', async () => {
    const pending = deferred<void>();
    const attempt = useAttempt(() => 'It failed');
    const done = attempt.run('Doing it', () => pending.promise);
    expect(attempt.busy.value).toBe(true);
    pending.resolve();
    expect(await done).toBe(true);
    expect(attempt.busy.value).toBe(false);
    expect(attempt.error.value).toBeNull();
  });

  it('clears an earlier error when it starts', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const attempt = useAttempt(() => 'It failed');
    await attempt.run('Doing it', () => Promise.reject(new HttpError('/it', 500)));
    expect(attempt.error.value).toBe('It failed');
    await attempt.run('Doing it', async () => {});
    expect(attempt.error.value).toBeNull();
  });

  it('logs and words a failure, and is no longer busy', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failure = new HttpError('/it', 500);
    const attempt = useAttempt(() => 'It failed');
    expect(await attempt.run('Doing it', () => Promise.reject(failure))).toBe(false);
    expect(attempt.busy.value).toBe(false);
    expect(attempt.error.value).toBe('It failed');
    expect(consoleError).toHaveBeenCalledExactlyOnceWith('Doing it failed:', failure);
  });

  it('words the failure in the language of the moment, not of the failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const text = ref('Không làm được');
    const attempt = useAttempt(() => text.value);
    await attempt.run('Doing it', () => Promise.reject(new HttpError('/it', 500)));
    expect(attempt.error.value).toBe('Không làm được');
    text.value = 'It failed';
    expect(attempt.error.value).toBe('It failed');
  });

  it('says nothing when the student is signed out', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const attempt = useAttempt(() => 'It failed');
    expect(await attempt.run('Doing it', () => Promise.reject(new HttpError('/it', 401)))).toBe(false);
    expect(attempt.error.value).toBeNull();
    expect(consoleError).not.toHaveBeenCalled();
  });
});
