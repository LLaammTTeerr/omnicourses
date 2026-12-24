import type { AcademicCalendarDto, AcademicCalendarEventDto, CalendarProgramDto } from '../api-contract.generated.js';
import { requestAsUser } from '../auth/store.js';

export type AcademicCalendar = AcademicCalendarDto;
export type CalendarProgram = CalendarProgramDto;
export type CalendarEvent = AcademicCalendarEventDto;
export type CalendarEventKind = CalendarEvent['kind'];
export const CALENDAR_EVENT_KINDS = ['term_start', 'term_end', 'registration', 'add_drop', 'exam_period', 'holiday', 'other'] as const satisfies readonly CalendarEventKind[];

export const fetchAcademicCalendar = () => requestAsUser<AcademicCalendar>('GET', '/academic-calendar');
