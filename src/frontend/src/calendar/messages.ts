import type { Lang } from '../locale.js';
import type { CalendarEventKind } from './api.js';
import { weekday } from './dates.js';

interface CalendarMessages {
  title: string;
  grid: string;
  view: string;
  week: string;
  month: string;
  pickWeek: string;
  pickMonth: string;
  today: string;
  previous: string;
  next: string;
  now: string;
  weekNumber: (n: number) => string;
  weekdays: readonly string[];
  spokenWeekdays: readonly string[];
  day: (iso: string) => string;
  longDay: (iso: string) => string;
  spokenDay: (iso: string) => string;
  monthName: (iso: string) => string;
  monthShort: (iso: string) => string;
  days: (n: number) => string;
  kinds: Record<CalendarEventKind, string>;
  term: (n: 1 | 2 | 3, year: number) => string;
  wholeYear: (year: number) => string;
  academicYear: (year: number) => string;
  upcoming: string;
  endsIn: (days: number) => string;
  openPlans: string;
  startsIn: (days: number) => string;
  noDates: string;
  openGuides: string;
  noUpcoming: string;
  noProgram: string;
  finishOnboarding: string;
  more: (n: number) => string;
  moreLabel: (n: number, iso: string) => string;
  when: string;
  termLabel: string;
  notes: string;
  source: string;
  sourceLink: string;
  updated: string;
  loadFailed: string;
  addToMyCalendar: string;
  saved: (file: string) => string;
}

const pad = (n: string) => n.padStart(2, '0');
const parts = (iso: string) => iso.split('-') as [string, string, string];
const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const VI_WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const VI_SPOKEN_WEEKDAYS = ['thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy', 'Chủ nhật'];
const EN_SPOKEN_WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const EN_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SHORT_MONTH_LENGTH = 3;
const enMonth = (iso: string) => EN_MONTHS[Number(parts(iso)[1]) - 1]!;
const enMonthShort = (iso: string) => enMonth(iso).slice(0, SHORT_MONTH_LENGTH);
const viLongDay = (iso: string) => `${VI_WEEKDAYS[weekday(iso)]}, ${pad(parts(iso)[2])}/${pad(parts(iso)[1])}/${parts(iso)[0]}`;
const viSpokenDay = (iso: string) => `${VI_SPOKEN_WEEKDAYS[weekday(iso)]}, ${Number(parts(iso)[2])}/${Number(parts(iso)[1])}/${parts(iso)[0]}`;
const enLongDay = (iso: string) => `${EN_WEEKDAYS[weekday(iso)]}, ${Number(parts(iso)[2])} ${enMonthShort(iso)} ${parts(iso)[0]}`;

export const CALENDAR_EVENT_KIND_NAMES: Record<Lang, Record<CalendarEventKind, string>> = {
  vi: {
    term_start: 'Bắt đầu học kỳ',
    term_end: 'Kết thúc học kỳ',
    registration: 'Đăng ký môn học',
    add_drop: 'Điều chỉnh đăng ký',
    exam_period: 'Thi',
    holiday: 'Nghỉ',
    other: 'Mốc khác',
  },
  en: {
    term_start: 'Term starts',
    term_end: 'Term ends',
    registration: 'Course registration',
    add_drop: 'Add and drop',
    exam_period: 'Exams',
    holiday: 'Holiday',
    other: 'Other',
  },
};

export const CALENDAR_MESSAGES: Record<Lang, CalendarMessages> = {
  vi: {
    title: 'Lịch',
    grid: 'Lưới lịch',
    view: 'Kiểu xem',
    week: 'Tuần',
    month: 'Tháng',
    pickWeek: 'Chọn tuần',
    pickMonth: 'Chọn tháng',
    today: 'Hôm nay',
    previous: 'Trước',
    next: 'Sau',
    now: 'nay',
    weekNumber: (n) => `Tuần ${n}`,
    weekdays: VI_WEEKDAYS,
    spokenWeekdays: VI_SPOKEN_WEEKDAYS,
    day: (iso) => `${Number(parts(iso)[2])}/${Number(parts(iso)[1])}`,
    longDay: viLongDay,
    spokenDay: viSpokenDay,
    monthName: (iso) => `Tháng ${Number(parts(iso)[1])}, ${parts(iso)[0]}`,
    monthShort: (iso) => `Th${Number(parts(iso)[1])}`,
    days: (n) => `${n} ngày`,
    kinds: CALENDAR_EVENT_KIND_NAMES.vi,
    term: (n, year) => `Học kỳ ${n}, ${year}–${year + 1}`,
    wholeYear: (year) => `Cả năm học ${year}–${year + 1}`,
    academicYear: (year) => `Năm học ${year}–${year + 1}`,
    upcoming: 'Sắp tới',
    endsIn: (days) => (days === 0 ? 'Hôm nay là ngày cuối' : `Đang diễn ra, còn ${days} ngày`),
    openPlans: 'Mở lộ trình',
    startsIn: (days) => (days === 1 ? 'Ngày mai' : `Còn ${days} ngày`),
    noDates: 'Chưa có lịch của trường',
    openGuides: 'Mở hướng dẫn',
    noUpcoming: 'Không còn mốc nào sắp tới',
    noProgram: 'Chọn chương trình để xem lịch của trường',
    finishOnboarding: 'Chọn chương trình',
    more: (n) => `+${n}`,
    moreLabel: (n, iso) => `${n} mốc khác vào ${viSpokenDay(iso)}, mở tuần đó`,
    when: 'Thời gian',
    termLabel: 'Học kỳ',
    notes: 'Ghi chú',
    source: 'Nguồn',
    sourceLink: 'Thông báo của trường',
    updated: 'Cập nhật',
    loadFailed: 'Không tải được lịch.',
    addToMyCalendar: 'Thêm vào lịch của tôi',
    saved: (file) => `Đã tải về ${file}. Mở tệp để thêm các mốc vào lịch.`,
  },
  en: {
    title: 'Calendar',
    grid: 'Calendar grid',
    view: 'View',
    week: 'Week',
    month: 'Month',
    pickWeek: 'Pick a week',
    pickMonth: 'Pick a month',
    today: 'Today',
    previous: 'Previous',
    next: 'Next',
    now: 'now',
    weekNumber: (n) => `Week ${n}`,
    weekdays: EN_WEEKDAYS,
    spokenWeekdays: EN_SPOKEN_WEEKDAYS,
    day: (iso) => `${Number(parts(iso)[2])} ${enMonthShort(iso)}`,
    longDay: enLongDay,
    spokenDay: enLongDay,
    monthName: (iso) => `${enMonth(iso)} ${parts(iso)[0]}`,
    monthShort: enMonthShort,
    days: (n) => (n === 1 ? '1 day' : `${n} days`),
    kinds: CALENDAR_EVENT_KIND_NAMES.en,
    term: (n, year) => `Term ${n}, ${year}–${year + 1}`,
    wholeYear: (year) => `Whole year ${year}–${year + 1}`,
    academicYear: (year) => `Academic year ${year}–${year + 1}`,
    upcoming: 'Coming up',
    endsIn: (days) => (days === 0 ? 'Last day today' : days === 1 ? 'On now, ends tomorrow' : `On now, ends in ${days} days`),
    openPlans: 'Open plans',
    startsIn: (days) => (days === 1 ? 'Tomorrow' : `In ${days} days`),
    noDates: 'No school dates yet',
    openGuides: 'Open guides',
    noUpcoming: 'Nothing else coming up',
    noProgram: 'Choose a program to see its school dates',
    finishOnboarding: 'Choose program',
    more: (n) => `+${n}`,
    moreLabel: (n, iso) => `${n} more ${n === 1 ? 'date' : 'dates'} on ${enLongDay(iso)}, open that week`,
    when: 'When',
    termLabel: 'Term',
    notes: 'Notes',
    source: 'Source',
    sourceLink: 'School announcement',
    updated: 'Updated',
    loadFailed: 'Could not load the calendar.',
    addToMyCalendar: 'Add to my calendar',
    saved: (file) => `Downloaded ${file}. Open it to add the dates.`,
  },
};
