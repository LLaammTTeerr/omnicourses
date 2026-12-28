import type { NotificationDto, NotificationEventDto, NotificationListDto, UnreadCountDto } from '../api-contract.generated.js';
import { requestAsUser } from '../auth/store.js';

export type Notification = NotificationDto;
export type NotificationEvent = NotificationEventDto;
export type NotificationList = NotificationListDto;
export type NotificationKind = Notification['kind'];
export const NOTIFICATION_KINDS = ['registration_soon', 'registration_open', 'term_start', 'transcript_changed'] as const satisfies readonly NotificationKind[];
export type NotificationLink = Notification['links'][number];
export const NOTIFICATION_LINKS = ['calendar', 'planner', 'audit'] as const satisfies readonly NotificationLink[];

export interface NotificationFilter {
  unread?: boolean;
  kinds?: readonly NotificationKind[];
}

const isKnownKind = ({ kind }: Notification) => NOTIFICATION_KINDS.some((known) => known === kind);

export async function fetchNotifications(limit: number, before: string | null = null, filter: NotificationFilter = {}): Promise<NotificationList> {
  const query = new URLSearchParams({ limit: String(limit), ...(before && { before }) });
  if (filter.unread !== undefined) query.set('unread', String(filter.unread));
  for (const kind of filter.kinds ?? []) query.append('kind', kind);
  const page = await requestAsUser<NotificationList>('GET', `/notifications?${query}`);
  return { ...page, notifications: page.notifications.filter(isKnownKind) };
}

export const fetchUnreadCount = () => requestAsUser<UnreadCountDto>('GET', '/notifications/unread-count');

export const markRead = (id: string) => requestAsUser<Notification>('POST', `/notifications/${encodeURIComponent(id)}/read`);

export const markAllRead = () => requestAsUser<UnreadCountDto>('POST', '/notifications/read-all');
