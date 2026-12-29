import type { Lang } from '../locale.js';
import { academicYearOf, termName } from '../terms.js';
import type { CalendarEvent } from './api.js';
import { addDays } from './dates.js';
import { eventTitle } from './present.js';

export const CALENDAR_FILE_TYPE = 'text/calendar;charset=utf-8';
const PRODUCT_ID = '-//OmniCourse//School dates//EN';
const UID_DOMAIN = 'omnicourse';
const LINE_BREAK = '\r\n';
const FOLD_PREFIX = ' ';
const MAX_LINE_OCTETS = 75;
const CONTROLS_EXCEPT_TAB = /[\x00-\x08\x0A-\x1F\x7F]/g;

export const eventsToSave = (events: readonly CalendarEvent[], today: string): CalendarEvent[] =>
  events.filter((e) => e.academicYear >= academicYearOf(today) || e.endsOn >= today);

const escapeText = (value: string): string => value.replace(/[\\;,]/g, '\\$&').replace(/\r\n|\r|\n/g, '\\n');

const withoutControls = (line: string): string => line.replace(CONTROLS_EXCEPT_TAB, '');
const dateValue = (isoDay: string): string => isoDay.replaceAll('-', '');
const utcStamp = (instant: Date): string => instant.toISOString().replace(/[-:]|\.\d{3}/g, '');

function fold(line: string): string {
  const encoder = new TextEncoder();
  let folded = '';
  let octets = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (octets + size > MAX_LINE_OCTETS) {
      folded += LINE_BREAK + FOLD_PREFIX;
      octets = FOLD_PREFIX.length;
    }
    folded += character;
    octets += size;
  }
  return folded;
}

function summary(event: CalendarEvent, lang: Lang): string {
  const title = eventTitle(event, lang);
  return event.term === null ? title : `${title} · ${termName({ year: event.academicYear, number: event.term }, lang)}`;
}

const eventLines = (event: CalendarEvent, lang: Lang, stamp: Date): string[] => [
  'BEGIN:VEVENT',
  `UID:${event.id}@${UID_DOMAIN}`,
  `DTSTAMP:${utcStamp(stamp)}`,
  `LAST-MODIFIED:${utcStamp(new Date(event.updatedAt))}`,
  `DTSTART;VALUE=DATE:${dateValue(event.startsOn)}`,
  `DTEND;VALUE=DATE:${dateValue(addDays(event.endsOn, 1))}`,
  'TRANSP:TRANSPARENT',
  `SUMMARY:${escapeText(summary(event, lang))}`,
  ...(event.notes ? [`DESCRIPTION:${escapeText(event.notes)}`] : []),
  ...(event.sourceUrl ? [`URL:${event.sourceUrl}`] : []),
  'END:VEVENT',
];

export interface CalendarFile {
  name: string;
  text: string;
}

export function calendarDownload(events: readonly CalendarEvent[], lang: Lang, today: string, stamp: Date): CalendarFile | null {
  const saved = eventsToSave(events, today);
  if (!saved.length) return null;
  const firstYear = Math.max(academicYearOf(today), Math.min(...saved.map((e) => e.academicYear)));
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:${PRODUCT_ID}`, ...saved.flatMap((e) => eventLines(e, lang, stamp)), 'END:VCALENDAR'];
  return { name: `omnicourse-${firstYear}-${firstYear + 1}.ics`, text: lines.map((line) => fold(withoutControls(line)) + LINE_BREAK).join('') };
}
