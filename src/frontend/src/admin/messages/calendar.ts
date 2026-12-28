import { CALENDAR_EVENT_KIND_NAMES } from '../../calendar/messages.js';
import type { Lang } from '../../locale.js';
import type { CalendarEventKind } from '../api.js';
import type { CalendarEventField } from '../forms.js';

export interface CalendarAdminMessages {
  noMatch: (query: string) => string;
  clearSearch: string;
  searchEvents: string;
  deleteConfirm: string;
  eventSave: string;
  heading: string;
  program: string;
  programsFailed: string;
  noPrograms: string;
  loadFailed: string;
  eventsTitle: (count: number) => string;
  addEvent: string;
  noEvents: string;
  columns: { title: string; kind: string; term: string; dates: string; actions: string };
  kinds: Record<CalendarEventKind, string>;
  pickKind: string;
  term: (number: number, year: number) => string;
  wholeYear: (year: number) => string;
  wholeYearOption: string;
  termOption: (number: number) => string;
  sourceLabel: (title: string) => string;
  editLabel: (title: string) => string;
  deleteLabel: (title: string) => string;
  dialogNew: string;
  dialogEdit: (title: string) => string;
  fields: Record<CalendarEventField, string>;
  pickYear: string;
  academicYearSpan: (year: number) => string;
  created: (title: string) => string;
  saved: (title: string) => string;
  deleted: (title: string) => string;
  noChange: string;
  deleteTitle: (title: string) => string;
  deleteBody: (program: string) => string;
}

export const CALENDAR_MESSAGES: Record<Lang, CalendarAdminMessages> = {
  vi: {
    noMatch: (query) => `Không có mốc nào khớp “${query}”`,
    clearSearch: 'Xóa tìm kiếm',
    searchEvents: 'Tìm mốc lịch',
    deleteConfirm: 'Xóa mốc lịch',
    eventSave: 'Lưu mốc lịch',
    heading: 'Lịch năm học của chương trình',
    program: 'Chương trình',
    programsFailed: 'Chưa tải được các chương trình bạn quản trị.',
    noPrograms: 'Bạn chưa quản trị chương trình nào.',
    loadFailed: 'Chưa tải được lịch năm học của chương trình này.',
    eventsTitle: (count) => `${count} mốc lịch năm học`,
    addEvent: 'Thêm mốc lịch',
    noEvents: 'Chưa có mốc lịch nào',
    columns: { title: 'Mốc lịch', kind: 'Loại', term: 'Học kỳ', dates: 'Thời gian', actions: 'Thao tác' },
    kinds: { ...CALENDAR_EVENT_KIND_NAMES.vi, registration: 'Đăng ký học phần' },
    pickKind: 'Chọn loại mốc lịch',
    term: (number, year) => `HK${number} · ${year}–${year + 1}`,
    wholeYear: (year) => `Cả năm ${year}–${year + 1}`,
    wholeYearOption: 'Cả năm',
    termOption: (number) => `Học kỳ ${number}`,
    sourceLabel: (title) => `Thông báo của trường: ${title}`,
    editLabel: (title) => `Sửa mốc lịch ${title}`,
    deleteLabel: (title) => `Xóa mốc lịch ${title}`,
    dialogNew: 'Mốc lịch mới',
    dialogEdit: (title) => `Sửa mốc lịch ${title}`,
    fields: {
      academicYear: 'Năm học',
      term: 'Học kỳ',
      kind: 'Loại mốc lịch',
      startsOn: 'Ngày bắt đầu',
      endsOn: 'Ngày kết thúc',
      title: 'Tiêu đề tiếng Việt',
      titleEn: 'Tiêu đề tiếng Anh',
      sourceUrl: 'Liên kết thông báo (https)',
      notes: 'Ghi chú',
    },
    pickYear: 'Chọn năm học',
    academicYearSpan: (year) => `${year}–${year + 1}`,
    created: (title) => `Đã thêm mốc lịch “${title}”.`,
    saved: (title) => `Đã lưu mốc lịch “${title}”.`,
    deleted: (title) => `Đã xóa mốc lịch “${title}”.`,
    noChange: 'Không có gì thay đổi.',
    deleteTitle: (title) => `Xóa mốc lịch “${title}”?`,
    deleteBody: (program) => `Sinh viên chương trình ${program} sẽ không còn thấy mốc này.`,
  },
  en: {
    noMatch: (query) => `No school date matches “${query}”`,
    clearSearch: 'Clear search',
    searchEvents: 'Search school dates',
    deleteConfirm: 'Delete school date',
    eventSave: 'Save school date',
    heading: 'School calendar of a program',
    program: 'Program',
    programsFailed: 'Could not load the programs you administer.',
    noPrograms: 'You do not administer any program.',
    loadFailed: 'Could not load the school calendar of this program.',
    eventsTitle: (count) => (count === 1 ? '1 school date' : `${count} school dates`),
    addEvent: 'Add school date',
    noEvents: 'No school dates yet',
    columns: { title: 'School date', kind: 'Kind', term: 'Term', dates: 'Dates', actions: 'Actions' },
    kinds: CALENDAR_EVENT_KIND_NAMES.en,
    pickKind: 'Choose a kind',
    term: (number, year) => `Term ${number} · ${year}–${year + 1}`,
    wholeYear: (year) => `Whole year ${year}–${year + 1}`,
    wholeYearOption: 'Whole year',
    termOption: (number) => `Term ${number}`,
    sourceLabel: (title) => `School announcement: ${title}`,
    editLabel: (title) => `Edit the school date ${title}`,
    deleteLabel: (title) => `Delete the school date ${title}`,
    dialogNew: 'New school date',
    dialogEdit: (title) => `Edit the school date ${title}`,
    fields: {
      academicYear: 'Academic year',
      term: 'Term',
      kind: 'Kind',
      startsOn: 'First day',
      endsOn: 'Last day',
      title: 'Vietnamese title',
      titleEn: 'English title',
      sourceUrl: 'Announcement link (https)',
      notes: 'Notes',
    },
    pickYear: 'Pick a year',
    academicYearSpan: (year) => `${year}–${year + 1}`,
    created: (title) => `Added the school date “${title}”.`,
    saved: (title) => `Saved the school date “${title}”.`,
    deleted: (title) => `Deleted the school date “${title}”.`,
    noChange: 'Nothing changed.',
    deleteTitle: (title) => `Delete the school date “${title}”?`,
    deleteBody: (program) => `Students of ${program} will no longer see it.`,
  },
};
