import { CALENDAR_MESSAGES } from '../calendar/messages.js';
import { eventTitle } from '../calendar/present.js';
import { type Lang, writeDate } from '../locale.js';
import type { Notification, NotificationKind, NotificationLink } from './api.js';
import type { NotificationFilterKey } from './inbox-filters.js';

interface NotificationMessages {
  title: string;
  kinds: Record<NotificationKind, string>;
  opensOn: (day: string) => string;
  closesOn: (day: string) => string;
  links: Record<NotificationLink, string>;
  unread: string;
  markRead: string;
  markReadOf: (title: string) => string;
  markAllRead: string;
  allRead: string;
  markFailed: string;
  older: string;
  olderFailed: string;
  empty: string;
  loading: string;
  loadFailed: string;
  retry: string;
  bell: (unread: number) => string;
  badge: (unread: number) => string;
  recent: string;
  viewAll: string;
  filter: string;
  filters: Record<NotificationFilterKey, string>;
  filterEmpty: string;
}

export const NOTIFICATION_MESSAGES: Record<Lang, NotificationMessages> = {
  vi: {
    title: 'Thông báo',
    kinds: {
      registration_soon: 'Nhắc lịch đăng ký môn học',
      registration_open: 'Ngày mở đăng ký môn học',
      term_start: 'Ngày đầu học kỳ',
      transcript_changed: 'Bảng điểm đã thay đổi',
    },
    opensOn: (day) => `Mở ngày ${day}`,
    closesOn: (day) => `Đến hết ${day}`,
    links: { calendar: 'Mở lịch', planner: 'Mở lộ trình', audit: 'Mở xét tốt nghiệp' },
    unread: 'Chưa đọc',
    markRead: 'Đánh dấu đã đọc',
    markReadOf: (title) => `Đánh dấu đã đọc: ${title}`,
    markAllRead: 'Đánh dấu tất cả đã đọc',
    allRead: 'Đã đọc hết thông báo.',
    markFailed: 'Không đánh dấu được là đã đọc.',
    older: 'Xem thông báo cũ hơn',
    olderFailed: 'Không tải được thông báo cũ hơn.',
    empty: 'Chưa có thông báo',
    loading: 'Đang tải thông báo…',
    loadFailed: 'Không tải được thông báo.',
    retry: 'Thử lại',
    bell: (n) => (n === 0 ? 'Thông báo' : `Thông báo, ${n} chưa đọc`),
    badge: (n) => `${n} chưa đọc`,
    recent: 'Thông báo gần đây',
    viewAll: 'Xem tất cả thông báo',
    filter: 'Lọc thông báo',
    filters: { all: 'Tất cả', unread: 'Chưa đọc', registration: 'Đăng ký môn học', term: 'Học kỳ', transcript: 'Bảng điểm' },
    filterEmpty: 'Không có thông báo nào ở mục này.',
  },
  en: {
    title: 'Notifications',
    kinds: {
      registration_soon: 'Reminder: course registration',
      registration_open: 'First day of course registration',
      term_start: 'First day of the term',
      transcript_changed: 'Your transcript changed',
    },
    opensOn: (day) => `Opens ${day}`,
    closesOn: (day) => `Closes ${day}`,
    links: { calendar: 'Open the calendar', planner: 'Open your plans', audit: 'Open the degree audit' },
    unread: 'Unread',
    markRead: 'Mark as read',
    markReadOf: (title) => `Mark as read: ${title}`,
    markAllRead: 'Mark all as read',
    allRead: 'All marked as read.',
    markFailed: 'Could not mark as read.',
    older: 'Show older notifications',
    olderFailed: 'Older notifications could not be loaded.',
    empty: 'No notifications yet',
    loading: 'Loading notifications…',
    loadFailed: 'Notifications could not be loaded.',
    retry: 'Try again',
    bell: (n) => (n === 0 ? 'Notifications' : `Notifications, ${n} unread`),
    badge: (n) => `${n} unread`,
    recent: 'Recent notifications',
    viewAll: 'View all notifications',
    filter: 'Filter notifications',
    filters: { all: 'All', unread: 'Unread', registration: 'Registration', term: 'Term', transcript: 'Transcript' },
    filterEmpty: 'Nothing in this list.',
  },
};

export const headline = ({ kind, event }: Notification, lang: Lang): string => (event ? eventTitle(event, lang) : NOTIFICATION_MESSAGES[lang].kinds[kind]);

export function dueLine({ kind, event }: Notification, lang: Lang): string {
  if (!event) return '';
  const { day } = CALENDAR_MESSAGES[lang];
  const { opensOn, closesOn } = NOTIFICATION_MESSAGES[lang];
  if (kind === 'registration_soon') return opensOn(day(event.startsOn));
  if (kind === 'registration_open') return closesOn(day(event.endsOn));
  return day(event.startsOn);
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const AGE_SHOWN_FOR_DAYS = 30;
const AGE_UNITS = [['day', DAY_MS], ['hour', HOUR_MS], ['minute', MINUTE_MS]] as const;

export function age(iso: string, lang: Lang, now = Date.now()): string {
  const passed = Math.max(now - Date.parse(iso), MINUTE_MS);
  if (passed > AGE_SHOWN_FOR_DAYS * DAY_MS) return writeDate(new Date(iso), lang);
  const [unit, length] = AGE_UNITS.find(([, ms]) => passed >= ms)!;
  return new Intl.RelativeTimeFormat(lang, { style: 'narrow' }).format(-Math.floor(passed / length), unit);
}
