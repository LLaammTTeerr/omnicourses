import { statusOf } from '../api.js';
import { reportFailure } from '../async-load.js';
import { fetchCurriculum, type Curriculum, type CurriculumCourse } from '../curriculum/api.js';
import { vietnamDate } from '../terms.js';
import { fetchAdminPrograms, fetchProgramCalendar, type AcademicCalendar, type AdminCurriculum, type AdminProgram, type CalendarEvent } from './api.js';

const NOT_FOUND_STATUS = 404;

export interface MissingRecords {
  courses: number;
  groups: number;
  prerequisites: number;
  terms: number;
  firstGroupToFill: string | null;
}

export type CohortState = { state: 'read'; missing: MissingRecords } | { state: 'none' } | { state: 'failed' };
export type CalendarState = { state: 'read'; next: CalendarEvent | null } | { state: 'failed' };

export interface CohortOverview {
  cohort: AdminCurriculum;
  records: CohortState;
}
export interface ProgramOverview {
  program: AdminProgram;
  cohorts: CohortOverview[];
  calendar: CalendarState;
}

const lacksRecords = (course: CurriculumCourse): boolean => course.prerequisites === null || course.offeringTerms === null;

export function missingRecords({ requirementGroups }: Pick<Curriculum, 'requirementGroups'>): MissingRecords {
  const courses = [...new Map(requirementGroups.flatMap((group) => group.courses).map((course) => [course.code, course])).values()];
  return {
    courses: courses.length,
    groups: requirementGroups.length,
    prerequisites: courses.filter((course) => course.prerequisites === null).length,
    terms: courses.filter((course) => course.offeringTerms === null).length,
    firstGroupToFill: requirementGroups.find((group) => group.courses.some(lacksRecords))?.id ?? null,
  };
}

export const nextEvent = (events: readonly CalendarEvent[], today: string): CalendarEvent | null =>
  events.filter((event) => event.endsOn >= today).sort((a, b) => a.startsOn.localeCompare(b.startsOn))[0] ?? null;

async function readCohort(program: AdminProgram, cohort: AdminCurriculum): Promise<CohortOverview> {
  try {
    return { cohort, records: { state: 'read', missing: missingRecords(await fetchCurriculum(program.code, cohort.cohortYear)) } };
  } catch (e) {
    if (statusOf(e) === NOT_FOUND_STATUS) return { cohort, records: { state: 'none' } };
    reportFailure('Loading a cohort for the administration overview', e);
    return { cohort, records: { state: 'failed' } };
  }
}

async function readCalendar(program: AdminProgram, today: string): Promise<CalendarState> {
  try {
    const { events }: AcademicCalendar = await fetchProgramCalendar(program.code);
    return { state: 'read', next: nextEvent(events, today) };
  } catch (e) {
    reportFailure('Loading a calendar for the administration overview', e);
    return { state: 'failed' };
  }
}

export async function readOverview(today = vietnamDate(new Date())): Promise<ProgramOverview[]> {
  const { programs } = await fetchAdminPrograms();
  return Promise.all(
    programs.map(async (program) => {
      const [cohorts, calendar] = await Promise.all([Promise.all(program.curricula.map((cohort) => readCohort(program, cohort))), readCalendar(program, today)]);
      return { program, cohorts, calendar };
    }),
  );
}
