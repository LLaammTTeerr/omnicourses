import { flushPromises } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../auth/store.js';
import { user } from '../auth/testing/fixtures.js';
import { useToast } from '../shell/toast.js';
import { mockApi, status } from '../testing/fetch.js';
import { signedInPinia } from '../testing/signed-in.js';
import { useUnread } from './store.js';
import { SOON } from './testing/fixtures.js';

const OTHER_STUDENT = '00000000-0000-4000-8000-000000000002';

function switchStudent(): void {
  const auth = useAuth();
  auth.clear();
  auth.token = 'zz-second-token';
  auth.user = user({ id: OTHER_STUDENT });
}

function heldResponse() {
  let answer: (response: Response) => void = () => {};
  const pending = new Promise<Response>((resolve) => { answer = resolve; });
  return { respond: () => pending, answer: (response: Response) => answer(response) };
}

describe('the unread count', () => {
  beforeEach(() => signedInPinia());

  it('reads the count of the signed-in student', async () => {
    mockApi({ 'GET /notifications/unread-count': { unread: 3 } });
    const unread = useUnread();
    await unread.refresh();
    expect(unread.count).toBe(3);
  });

  it('asks nothing while signed out', async () => {
    const fetch = mockApi({});
    useAuth().user = null;
    await useUnread().refresh();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps the last count when a read fails', async () => {
    mockApi({ 'GET /notifications/unread-count': { unread: 2 } });
    const unread = useUnread();
    await unread.refresh();
    vi.restoreAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockApi({ 'GET /notifications/unread-count': status(500) });
    await unread.refresh();
    expect(unread.count).toBe(2);
  });

  it('drops the count and a late answer when another student signs in', async () => {
    let answer: (r: Response) => void = () => {};
    mockApi({ 'GET /notifications/unread-count': () => new Promise<Response>((resolve) => (answer = resolve)) });
    const unread = useUnread();
    unread.set(4);
    const late = unread.refresh();
    useAuth().user = user({ id: '00000000-0000-4000-8000-000000000002' });
    expect(unread.count).toBe(0);
    answer(Response.json({ unread: 9 }));
    await late;
    await flushPromises();
    expect(unread.count).toBe(0);
  });

  it.each([200, 401, 500])('discards the previous student’s read-one response (%i)', async (code) => {
    const old = heldResponse();
    mockApi({ [`POST /notifications/${SOON.id}/read`]: old.respond });
    const unread = useUnread();
    const late = unread.readOne(SOON.id);

    switchStudent();
    old.answer(Response.json({ ...SOON, readAt: SOON.createdAt }, { status: code }));
    expect(await late).toBe(false);
    expect(unread.isUnread(SOON)).toBe(true);
    expect(useAuth().user?.id).toBe(OTHER_STUDENT);
    expect(useToast().message).toBe('');
  });

  it.each([200, 401, 500])('discards the previous student’s read-all response (%i) during the current read-all', async (code) => {
    const old = heldResponse();
    const current = heldResponse();
    let requests = 0;
    mockApi({ 'POST /notifications/read-all': () => (requests++ === 0 ? old.respond() : current.respond()) });
    const unread = useUnread();
    const late = unread.readAll();

    switchStudent();
    unread.set(4);
    const active = unread.readAll();

    old.answer(Response.json({ unread: 0 }, { status: code }));
    expect(await late).toBe(false);
    expect(useAuth().user?.id).toBe(OTHER_STUDENT);
    expect(unread.count).toBe(0);
    expect(unread.allRead).toBe(0);
    expect(unread.markingAll).toBe(true);
    expect(useToast().message).toBe('');

    current.answer(Response.json({ unread: 0 }));
    expect(await active).toBe(true);
    expect(unread.markingAll).toBe(false);
  });

  it('shows one notification read before the server answers, and one request for two presses', async () => {
    const held = heldResponse();
    const fetch = mockApi({ [`POST /notifications/${SOON.id}/read`]: held.respond });
    const unread = useUnread();
    unread.set(2);
    const first = unread.readOne(SOON.id);
    const second = unread.readOne(SOON.id);
    expect([unread.isUnread(SOON), unread.count]).toEqual([false, 1]);
    held.answer(Response.json({ ...SOON, readAt: SOON.createdAt }));
    expect(await Promise.all([first, second])).toEqual([true, true]);
    expect([unread.isUnread(SOON), unread.count]).toEqual([false, 1]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('puts the unread mark and the count back when the server refuses, and offers to try again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let refuse = true;
    mockApi({
      [`POST /notifications/${SOON.id}/read`]: () => (refuse ? status(500)() : Response.json({ ...SOON, readAt: SOON.createdAt })),
      'GET /notifications/unread-count': { unread: 1 },
    });
    const unread = useUnread();
    unread.set(2);
    expect(await unread.readOne(SOON.id)).toBe(false);
    expect([unread.isUnread(SOON), unread.count]).toEqual([true, 2]);
    refuse = false;
    useToast().act();
    await flushPromises();
    expect([unread.isUnread(SOON), unread.count]).toEqual([false, 1]);
  });

  it('shows everything read before the server answers, and puts it back when the server refuses', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const held = heldResponse();
    mockApi({ 'POST /notifications/read-all': held.respond });
    const unread = useUnread();
    unread.set(3);
    const marking = unread.readAll();
    expect([unread.isUnread(SOON), unread.count]).toEqual([false, 0]);
    held.answer(status(500)());
    expect(await marking).toBe(false);
    expect([unread.isUnread(SOON), unread.count]).toEqual([true, 3]);
    expect(useToast().action?.label).toBe('Thử lại');
  });

  it('lets a count set after marking all read win over a read still on its way', async () => {
    let answer: (r: Response) => void = () => {};
    mockApi({ 'GET /notifications/unread-count': () => new Promise<Response>((resolve) => (answer = resolve)) });
    const unread = useUnread();
    const late = unread.refresh();
    unread.set(0);
    answer(Response.json({ unread: 5 }));
    await late;
    expect(unread.count).toBe(0);
  });
});
