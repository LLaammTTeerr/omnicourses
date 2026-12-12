import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../api.js';
import { requestAsUser, useAuth } from '../auth/store.js';
import { user } from '../auth/testing/fixtures.js';
import { mockApi, status } from '../testing/fetch.js';
import { useAdminAccess } from './access.js';
import { PROGRAM_ADMIN } from './testing/fixtures.js';
import { emptyFields, useWrites } from './write.js';

function signIn(): void {
  setActivePinia(createPinia());
  const auth = useAuth();
  auth.token = 'zz-token';
  auth.user = user();
  vi.spyOn(console, 'error').mockImplementation(() => {});
}

const refusal = (status: number, code: string, extra: Record<string, unknown> = {}) => new HttpError('/admin/x', status, 'PUT', ['x'], code, { statusCode: status, code, message: 'x', ...extra });

describe('what a write ends in (UC-11 A7)', () => {
  beforeEach(signIn);
  afterEach(() => vi.restoreAllMocks());

  it('reports saved when the API answers, without reloading', async () => {
    const landed = vi.fn(async () => true);
    expect(await useWrites().send(async () => 'value', landed)).toEqual({ outcome: 'saved', value: 'value' });
    expect(landed).not.toHaveBeenCalled();
  });

  it('reports a refusal as the API gave it, without reloading', async () => {
    const landed = vi.fn(async () => true);
    const result = await useWrites().send(() => Promise.reject(refusal(409, 'duplicate_name')), landed);
    expect(result).toEqual({ outcome: 'refused', failure: { kind: 'conflict', code: 'duplicate_name', references: [] } });
    expect(landed).not.toHaveBeenCalled();
  });

  it.each([
    ['a network error', new TypeError('Failed to fetch')],
    ['a timeout', new DOMException('The operation timed out.', 'TimeoutError')],
    ['a server error', new HttpError('/admin/x', 503, 'PUT')],
  ])('reloads the saved data after %s, and only then says whether the change is saved', async (_name, lost) => {
    const order: string[] = [];
    const write = vi.fn(async () => {
      order.push('write');
      throw lost;
    });
    const result = await useWrites().send(write, async () => {
      order.push('reload');
      return true;
    });
    expect(result).toEqual({ outcome: 'confirmed' });
    expect(await useWrites().send(write, async () => false)).toEqual({ outcome: 'not_applied' });
    expect(order).toEqual(['write', 'reload', 'write']);
  });

  it('never repeats the write itself', async () => {
    const write = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')));
    await useWrites().send(write, async () => false);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('says the outcome is unknown when the saved data cannot be reloaded either, never saved', async () => {
    const result = await useWrites().send(
      () => Promise.reject(new TypeError('Failed to fetch')),
      () => Promise.reject(new TypeError('Failed to fetch')),
    );
    expect(result).toEqual({ outcome: 'unknown' });
  });

  it('reports a session that ended during the reload as signed out', async () => {
    const result = await useWrites().send(
      () => Promise.reject(new TypeError('Failed to fetch')),
      () => Promise.reject(new HttpError('/admin/x', 401)),
    );
    expect(result).toEqual({ outcome: 'refused', failure: { kind: 'signed_out' } });
  });
});

describe('useWrites', () => {
  beforeEach(signIn);
  afterEach(() => vi.restoreAllMocks());

  it('is busy while the write is out, and has no problem once saved', async () => {
    const writes = useWrites();
    let answer!: (value: string) => void;
    const sent = writes.send(
      () => new Promise<string>((resolve) => (answer = resolve)),
      async () => false,
    );
    expect(writes.busy.value).toBe(true);
    answer('saved with');
    expect(await sent).toEqual({ outcome: 'saved', value: 'saved with' });
    expect(writes.busy.value).toBe(false);
    expect(writes.problem.value).toBeNull();
  });

  it('keeps a refusal and an unknown outcome as the problem to show, and clears it for the next write', async () => {
    const writes = useWrites();
    await writes.send(() => Promise.reject(refusal(409, 'referenced_item', { references: ['links ZZ101'] })), async () => false);
    expect(writes.problem.value).toEqual({ outcome: 'refused', failure: { kind: 'conflict', code: 'referenced_item', references: ['links ZZ101'] } });
    await writes.send(() => Promise.reject(new TypeError('Failed to fetch')), async () => false);
    expect(writes.problem.value).toEqual({ outcome: 'not_applied' });
    await writes.send(() => Promise.reject(new TypeError('Failed to fetch')), async () => true);
    expect(writes.problem.value).toBeNull();
    await writes.send(() => Promise.reject(new TypeError('Failed to fetch')), () => Promise.reject(new TypeError('Failed to fetch')));
    expect(writes.problem.value).toEqual({ outcome: 'unknown' });
    writes.clear();
    expect(writes.problem.value).toBeNull();
  });

  it('settles an unknown outcome from the saved data when asked to reload, without sending the write again', async () => {
    const writes = useWrites();
    const write = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')));
    let landed: boolean | 'offline' = 'offline';
    const check = vi.fn(async () => {
      if (landed === 'offline') throw new TypeError('Failed to fetch');
      return landed;
    });
    await writes.send(write, check);
    expect(writes.problem.value).toEqual({ outcome: 'unknown' });

    expect(await writes.recheck()).toEqual({ outcome: 'unknown' });
    expect(writes.problem.value).toEqual({ outcome: 'unknown' });
    landed = false;
    expect(await writes.recheck()).toEqual({ outcome: 'not_applied' });
    expect(writes.problem.value).toEqual({ outcome: 'not_applied' });
    expect(await writes.recheck()).toBeNull();
    expect(check).toHaveBeenCalledTimes(3);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('sends nothing more while the outcome of the last write is unknown', async () => {
    const writes = useWrites();
    const offline = () => Promise.reject(new TypeError('Failed to fetch'));
    await writes.send(offline, offline);
    expect(writes.problem.value).toEqual({ outcome: 'unknown' });
    const again = vi.fn(async () => 'saved');
    expect(await writes.send(again, async () => true)).toEqual({ outcome: 'unknown' });
    expect(again).not.toHaveBeenCalled();
    expect(writes.problem.value).toEqual({ outcome: 'unknown' });
    writes.clear();
    expect(await writes.send(again, async () => true)).toEqual({ outcome: 'saved', value: 'saved' });
  });

  it('clears the problem when the reload shows the change was saved after all', async () => {
    const writes = useWrites();
    let online = false;
    await writes.send(
      () => Promise.reject(new TypeError('Failed to fetch')),
      async () => {
        if (!online) throw new TypeError('Failed to fetch');
        return true;
      },
    );
    expect(writes.problem.value).toEqual({ outcome: 'unknown' });
    online = true;
    const rechecked = writes.recheck();
    expect(writes.busy.value).toBe(true);
    expect(await rechecked).toEqual({ outcome: 'confirmed' });
    expect(writes.busy.value).toBe(false);
    expect(writes.problem.value).toBeNull();
  });

  it('has nothing to check again after a refusal or a save', async () => {
    const writes = useWrites();
    const check = vi.fn(async () => true);
    await writes.send(() => Promise.reject(refusal(409, 'duplicate_name')), check);
    expect(await writes.recheck()).toBeNull();
    await writes.send(async () => 'saved', check);
    expect(await writes.recheck()).toBeNull();
    expect(check).not.toHaveBeenCalled();
  });

  it('asks for the grants again after a 403, since one was revoked', async () => {
    const fetch = mockApi({ 'GET /admin/grants': PROGRAM_ADMIN });
    const writes = useWrites();
    await writes.send(() => Promise.reject(refusal(403, 'permission_required', { permission: 'catalog_maintainer' })), async () => false);
    await vi.waitFor(() => expect(useAdminAccess().grants).toEqual(PROGRAM_ADMIN));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(writes.problem.value).toEqual({ outcome: 'refused', failure: { kind: 'permission', permission: 'catalog_maintainer' } });
    expect(useAdminAccess().refusal).toEqual({ permission: 'catalog_maintainer' });
  });

  it('signs the user out on a 401 and shows no problem: the shell takes them to sign in', async () => {
    const writes = useWrites();
    mockApi({ 'PUT /admin/access/users/u/programs/p': status(401) });
    const result = await writes.send(() => requestAsUser('PUT', '/admin/access/users/u/programs/p'), async () => false);
    expect(result).toEqual({ outcome: 'refused', failure: { kind: 'signed_out' } });
    expect(writes.problem.value).toBeNull();
    expect(useAuth().signedIn).toBe(false);
  });

  it('says signed out, and sends and reloads nothing, when the session is already gone (#160)', async () => {
    useAuth().token = null;
    const writes = useWrites();
    const write = vi.fn(async () => 'saved');
    const landed = vi.fn(async () => true);
    expect(await writes.send(write, landed)).toEqual({ outcome: 'refused', failure: { kind: 'signed_out' } });
    expect(write).not.toHaveBeenCalled();
    expect(landed).not.toHaveBeenCalled();
    expect(writes.problem.value).toBeNull();
  });

  it('keeps with a refusal the fields the sent body left empty (#556)', async () => {
    const writes = useWrites();
    const sent = { academicYear: null, kind: null, startsOn: '', title: 'Khai giảng', term: 1 };
    const result = await writes.send(() => Promise.reject(refusal(400, 'validation_failed')), async () => false, sent);
    expect(result).toMatchObject({ outcome: 'refused', emptyFields: ['academicYear', 'kind', 'startsOn'] });
    expect(writes.problem.value).toMatchObject({ emptyFields: ['academicYear', 'kind', 'startsOn'] });
  });
});

describe('emptyFields: what a sent body left empty (#556)', () => {
  it('lists null and blank text, and leaves out filled values, zero, false and lists', () => {
    expect(emptyFields({ a: null, b: '  ', c: 'x', d: 0, e: false, f: [], g: [''] })).toEqual(['a', 'b']);
  });

  it('names an empty nested value by its path', () => {
    expect(emptyFields({ earliest: { yearOfStudy: null, number: 1 }, creditMinimum: null })).toEqual(['earliest.yearOfStudy', 'creditMinimum']);
  });
});
