import type { CalendarEventKind } from '../academic-calendar/academic-calendar-event.entity.js';
import { addDays } from '../config/time.js';

const CALENDAR_NOTIFICATION_KINDS = ['registration_soon', 'registration_open', 'term_start'] as const;
export type CalendarNotificationKind = (typeof CALENDAR_NOTIFICATION_KINDS)[number];

export const NOTIFICATION_KINDS = [...CALENDAR_NOTIFICATION_KINDS, 'transcript_changed'] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];
export const NOTIFICATION_KIND_DOC =
  'registration_soon: a registration window opens in seven days; registration_open: it opens today; term_start: a term starts today; transcript_changed: the student saved a transcript that differs from the one saved before';

const CALENDAR_NOTIFICATIONS = [
  { kind: 'registration_soon', eventKind: 'registration', daysAhead: 7 },
  { kind: 'registration_open', eventKind: 'registration', daysAhead: 0 },
  { kind: 'term_start', eventKind: 'term_start', daysAhead: 0 },
] as const satisfies readonly { kind: CalendarNotificationKind; eventKind: CalendarEventKind; daysAhead: number }[];

const DAYS_AHEAD = [...new Set(CALENDAR_NOTIFICATIONS.map((n) => n.daysAhead))].sort((a, b) => a - b);

export const NOTIFYING_EVENT_KINDS: readonly CalendarEventKind[] = [...new Set(CALENDAR_NOTIFICATIONS.map((n) => n.eventKind))];

export const startDaysDueOn = (day: string): string[] => DAYS_AHEAD.map((daysAhead) => addDays(day, daysAhead));

export const notificationsDue = (event: { kind: CalendarEventKind; startsOn: string }, day: string): CalendarNotificationKind[] =>
  CALENDAR_NOTIFICATIONS.filter(({ eventKind, daysAhead }) => eventKind === event.kind && event.startsOn === addDays(day, daysAhead)).map(({ kind }) => kind);

export const NOTIFICATION_LINKS = ['calendar', 'planner', 'audit'] as const;
export type NotificationLink = (typeof NOTIFICATION_LINKS)[number];

export const LINKS_OF: Record<NotificationKind, readonly NotificationLink[]> = {
  registration_soon: ['calendar', 'planner'],
  registration_open: ['calendar', 'planner'],
  term_start: ['calendar'],
  transcript_changed: ['audit'],
};
