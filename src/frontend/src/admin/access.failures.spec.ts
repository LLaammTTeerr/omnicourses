import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../auth/store.js';
import { user } from '../auth/testing/fixtures.js';
import { mockApi } from '../testing/fetch.js';
import { MAX_FAILED_LOADS, useAdminAccess } from './access.js';
import { PROGRAM_ADMIN } from './testing/fixtures.js';

const answers: ((answer: Response) => void)[] = [];
const works = () => Response.json(PROGRAM_ADMIN);
const fails = () => new Response(null, { status: 503 });

beforeEach(() => {
  setActivePinia(createPinia());
  const auth = useAuth();
  auth.token = 'zz-token';
  auth.user = user();
  answers.length = 0;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mockApi({ 'GET /admin/grants': () => new Promise<Response>((resolve) => answers.push(resolve)) });
});
afterEach(() => vi.restoreAllMocks());

async function failLatest(load: Promise<unknown>) {
  answers.at(-1)!(fails());
  await load;
}

async function olderThenNewer(older: () => Response, newer: () => Response) {
  const access = useAdminAccess();
  const first = access.load();
  const second = access.load({ fresh: true });
  answers[1]!(newer());
  await second;
  answers[0]!(older());
  await first;
  return access;
}

describe('the answer of a grants load that a newer load replaced (#160)', () => {
  it('does not report the grants as failed when the older load fails after the newer one worked', async () => {
    expect((await olderThenNewer(fails, works)).failed).toBe(false);
  });

  it('keeps the grants reported as failed when the older load works after the newer one failed', async () => {
    expect((await olderThenNewer(works, fails)).failed).toBe(true);
  });
});

describe('counting failed loads of the grants in a row (#160)', () => {
  it('counts one failed request once, however many asked for it', async () => {
    const access = useAdminAccess();
    await failLatest(Promise.all([access.load(), access.load()]));
    for (let failed = 1; failed < MAX_FAILED_LOADS - 1; failed++) await failLatest(access.load({ fresh: true }));
    expect(access.retryable).toBe(true);
    expect(console.error).toHaveBeenCalledTimes(MAX_FAILED_LOADS - 1);
  });
});
