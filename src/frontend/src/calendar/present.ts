import { formatSpan, type Lang } from '../locale.js';
import type { IconName } from '../shell/icons.js';
import type { CalendarEventKind } from './api.js';

interface Titled {
  title: string;
  titleEn: string | null;
}

interface Spanned {
  startsOn: string;
  endsOn: string;
}

export const EVENT_KIND_GROUP: Record<CalendarEventKind, string> = {
  term_start: 'g-core',
  term_end: 'g-core',
  registration: 'g-elec',
  add_drop: 'g-elec',
  exam_period: 'g-pol',
  holiday: 'g-gen',
  other: 'g-thesis',
};

export const EVENT_KIND_ICONS: Record<CalendarEventKind, IconName> = {
  term_start: 'flag',
  term_end: 'flag',
  registration: 'edit',
  add_drop: 'sliders',
  exam_period: 'file',
  holiday: 'sun',
  other: 'calendar',
};

const STUDENT_ACTION_KINDS: ReadonlySet<CalendarEventKind> = new Set(['registration', 'add_drop']);
export const isStudentAction = (kind: CalendarEventKind): boolean => STUDENT_ACTION_KINDS.has(kind);

export const eventTitle = (event: Titled, lang: Lang): string => (lang === 'en' && event.titleEn ? event.titleEn : event.title);

export const otherEventTitle = (event: Titled, lang: Lang): string | null => (lang === 'en' ? (event.titleEn ? event.title : null) : event.titleEn);

export const spanIn = (event: Spanned, format: (iso: string) => string): string => formatSpan(event.startsOn, event.endsOn, format);
