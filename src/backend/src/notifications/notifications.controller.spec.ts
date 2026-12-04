import { describe, expect, it, vi } from 'vitest';
import { User } from '../users/user.entity.js';
import { NotificationsController } from './notifications.controller.js';
import type { NotificationsQueryDto } from './notifications.dto.js';
import { NotificationsService } from './notifications.service.js';

const user = { id: '00000000-0000-4000-8000-0000000000aa' } as User;
const NOTIFICATION_ID = '00000000-0000-4000-8000-0000000000cc';

function setup() {
  const notifications = {
    list: vi.fn().mockResolvedValue({ notifications: [], nextBefore: null }),
    unreadCount: vi.fn().mockResolvedValue({ unread: 3 }),
    markAllRead: vi.fn().mockResolvedValue({ unread: 0 }),
    markRead: vi.fn().mockResolvedValue({ id: NOTIFICATION_ID }),
  };
  return { notifications, controller: new NotificationsController(notifications as unknown as NotificationsService) };
}

describe('NotificationsController', () => {
  it('lists the notifications of the signed-in user for the query', async () => {
    const { notifications, controller } = setup();
    const query = { limit: 5, unread: true } as NotificationsQueryDto;
    await expect(controller.list(user, query)).resolves.toEqual({ notifications: [], nextBefore: null });
    expect(notifications.list).toHaveBeenCalledWith(user.id, query);
  });

  it('counts the unread notifications', async () => {
    const { notifications, controller } = setup();
    await expect(controller.unreadCount(user)).resolves.toEqual({ unread: 3 });
    expect(notifications.unreadCount).toHaveBeenCalledWith(user.id);
  });

  it('marks every notification read and returns the new count', async () => {
    const { notifications, controller } = setup();
    await expect(controller.markAllRead(user)).resolves.toEqual({ unread: 0 });
    expect(notifications.markAllRead).toHaveBeenCalledWith(user.id);
  });

  it('marks one notification read', async () => {
    const { notifications, controller } = setup();
    await expect(controller.markRead(user, NOTIFICATION_ID)).resolves.toEqual({ id: NOTIFICATION_ID });
    expect(notifications.markRead).toHaveBeenCalledWith(user.id, NOTIFICATION_ID);
  });

  it('passes a not found failure on to the caller', async () => {
    const { notifications, controller } = setup();
    notifications.markRead.mockRejectedValueOnce(new Error('not_found'));
    await expect(controller.markRead(user, NOTIFICATION_ID)).rejects.toThrow('not_found');
  });
});
