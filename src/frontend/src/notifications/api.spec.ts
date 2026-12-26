import { beforeEach, describe, expect, it, vi } from 'vitest';
import { API_URL } from '../api.js';
import { contractEnum } from '../testing/contract.js';
import { signedInPinia } from '../testing/signed-in.js';
import { fetchNotifications, fetchUnreadCount, markAllRead, markRead, NOTIFICATION_KINDS, NOTIFICATION_LINKS } from './api.js';
import { SOON } from './testing/fixtures.js';

describe('notification values against the contract (ADR 0018)', () => {
  it('has the kinds and link keys of the contract', () => {
    expect([...NOTIFICATION_KINDS].sort()).toEqual(contractEnum('NotificationDto', 'kind'));
    expect([...NOTIFICATION_LINKS].sort()).toEqual(contractEnum('NotificationDto', 'links'));
  });
});

describe('the notification calls', () => {
  beforeEach(() => signedInPinia());

  const answering = (body: unknown) => vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(body));
  const asStudent = (method: string) => expect.objectContaining({ method, headers: { Authorization: 'Bearer zz-token' } });

  it('reads a page of notifications, and the page after a given one', async () => {
    const fetch = answering({ notifications: [], nextBefore: null });
    await fetchNotifications(50);
    expect(fetch).toHaveBeenLastCalledWith(`${API_URL}/notifications?limit=50`, asStudent('GET'));
    await fetchNotifications(50, SOON.id);
    expect(fetch).toHaveBeenLastCalledWith(`${API_URL}/notifications?limit=50&before=${SOON.id}`, asStudent('GET'));
  });

  it('leaves out a kind that a newer server sends, so an open tab still shows the others', async () => {
    answering({ notifications: [{ ...SOON, id: 'zz-newer', kind: 'zz_newer_kind' }, SOON], nextBefore: SOON.id });
    await expect(fetchNotifications(50)).resolves.toEqual({ notifications: [SOON], nextBefore: SOON.id });
  });

  it('reads the unread count, marks one notification read and marks all read', async () => {
    const fetch = answering({ unread: 2 });
    await expect(fetchUnreadCount()).resolves.toEqual({ unread: 2 });
    expect(fetch).toHaveBeenLastCalledWith(`${API_URL}/notifications/unread-count`, asStudent('GET'));
    await markRead(SOON.id);
    expect(fetch).toHaveBeenLastCalledWith(`${API_URL}/notifications/${SOON.id}/read`, asStudent('POST'));
    await markAllRead();
    expect(fetch).toHaveBeenLastCalledWith(`${API_URL}/notifications/read-all`, asStudent('POST'));
  });
});
