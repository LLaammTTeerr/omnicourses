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

export const EVENT_KIND_ICONS: Record<CalendarEventKind, IconName> = {
  term_start: 'flag',
  term_end: 'flag',
  registration: 'edit',
  add_drop: 'sliders',
  exam_period: 'file',
  holiday: 'sun',
  other: 'calendar',
};

type EventPaint = 'action' | 'exam' | 'off' | 'plain';
export const EVENT_KIND_PAINTS: Record<CalendarEventKind, EventPaint> = {
  term_start: 'plain',
  term_end: 'plain',
  registration: 'action',
  add_drop: 'action',
  exam_period: 'exam',
  holiday: 'off',
  other: 'plain',
};

export const isStudentAction = (kind: CalendarEventKind): boolean => EVENT_KIND_PAINTS[kind] === 'action';

export const eventTitle = (event: Titled, lang: Lang): string => (lang === 'en' && event.titleEn ? event.titleEn : event.title);

export const otherEventTitle = (event: Titled, lang: Lang): string | null => (lang === 'en' ? (event.titleEn ? event.title : null) : event.titleEn);

export const spanIn = (event: Spanned, format: (iso: string) => string): string => formatSpan(event.startsOn, event.endsOn, format);
