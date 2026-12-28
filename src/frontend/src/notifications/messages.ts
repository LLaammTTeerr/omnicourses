import { eventTitle, spanIn } from '../calendar/present.js';
import { formatDate, type Lang } from '../locale.js';
import type { NotificationEvent, NotificationKind, NotificationLink } from './api.js';
import type { NotificationFilterKey } from './inbox-filters.js';

interface NotificationMessages {
  title: string;
  subtitle: (unread: number) => string;
  kinds: Record<NotificationKind, string>;
  transcriptDetail: string;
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

export const eventLine = (event: NotificationEvent, lang: Lang) => `${eventTitle(event, lang)} · ${spanIn(event, (iso) => formatDate(iso, lang))}`;

export const NOTIFICATION_MESSAGES: Record<Lang, NotificationMessages> = {
  vi: {
    title: 'Thông báo',
    subtitle: (n) => (n === 0 ? 'Bạn đã đọc hết thông báo' : `${n} thông báo chưa đọc`),
    kinds: {
      registration_soon: 'Nhắc lịch đăng ký học phần',
      registration_open: 'Ngày mở đăng ký học phần',
      term_start: 'Ngày đầu học kỳ',
      transcript_changed: 'Bảng điểm đã thay đổi',
    },
    transcriptDetail: 'Bảng điểm mới khác bản trước. Hãy xem lại kết quả xét tốt nghiệp.',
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
    filters: { all: 'Tất cả', unread: 'Chưa đọc', registration: 'Đăng ký học phần', term: 'Học kỳ', transcript: 'Bảng điểm' },
    filterEmpty: 'Không có thông báo nào ở mục này.',
  },
  en: {
    title: 'Notifications',
    subtitle: (n) => (n === 0 ? 'You have read every notification' : `${n} unread ${n === 1 ? 'notification' : 'notifications'}`),
    kinds: {
      registration_soon: 'Reminder: course registration',
      registration_open: 'First day of course registration',
      term_start: 'First day of the term',
      transcript_changed: 'Your transcript changed',
    },
    transcriptDetail: 'Your new transcript differs from the last one. Check your degree audit again.',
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
