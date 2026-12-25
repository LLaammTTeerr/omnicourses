import type {
  AccessProgramListDto,
  AdminCurriculumDto,
  AdminProgramDto,
  AdminProgramListDto,
  AffectedCurriculumDto,
  CatalogImportPreviewDto,
  CatalogImportRowDto,
  CohortDetailsDto,
  CohortListDto,
  CourseRegistrationRuleDto,
  CreateCalendarEventDto,
  CreateCohortDto,
  CreateCourseDto,
  CreateProgramDto,
  ExpectedPrerequisitesDto,
  ExpectedRegistrationRuleDto,
  ExpectedTermsDto,
  CreateRequirementGroupDto,
  FieldErrorDto,
  FieldErrorValuesDto,
  GroupLinkImportPreviewDto,
  GroupOptionsDto,
  ImportConfirmRequestDto,
  ImportPreviewRequestDto,
  ImportResultDto,
  ImportRowErrorDto,
  OfferingTermsDto,
  PrerequisitesDto,
  ProgramDetailsDto,
  RequirementGroupAdminDto,
  SetGroupOptionsDto,
  SetOfferingTermsDto,
  SetPrerequisitesDto,
  UpdateCalendarEventDto,
  UpdateCohortDto,
  UpdateCourseDto,
  UpdateProgramDto,
  UpdateRequirementGroupDto,
} from '../api-contract.generated.js';
import { segment } from '../api.js';
import { requestAsUser } from '../auth/store.js';
import { CALENDAR_EVENT_KINDS, type AcademicCalendar, type CalendarEvent, type CalendarEventKind, type CalendarProgram } from '../calendar/api.js';
import type { Course, RegistrationRule } from '../curriculum/api.js';
import type { GlobalPermission, UserGrants } from './grants.js';

export { CALENDAR_EVENT_KINDS, type AcademicCalendar, type CalendarEvent, type CalendarEventKind, type CalendarProgram };

export type AdminCurriculum = AdminCurriculumDto;
export type AdminProgram = AdminProgramDto;
export type AdminProgramList = AdminProgramListDto;
export type AccessProgramList = AccessProgramListDto;
export type CohortDetails = CohortDetailsDto;

export interface CohortRef {
  programId: string;
  curriculumId: string;
}

export type CreateProgramBody = CreateProgramDto;
export type UpdateProgramBody = UpdateProgramDto;
export type CreateCohortBody = CreateCohortDto;
export type UpdateCohortBody = UpdateCohortDto;
export type CreateGroupBody = CreateRequirementGroupDto;
export type UpdateGroupBody = UpdateRequirementGroupDto;
export type CreateCourseBody = CreateCourseDto;
export type UpdateCourseBody = UpdateCourseDto;
export type CreateCalendarEventBody = CreateCalendarEventDto;
export type UpdateCalendarEventBody = UpdateCalendarEventDto;
export type CalendarTerm = NonNullable<CalendarEvent['term']>;

export type Entered<T> = { [K in keyof T]: T[K] | string | null };
type EnteredNumber = number | string | null;

export interface RegistrationRuleBody {
  earliest: { yearOfStudy: EnteredNumber; number: EnteredNumber } | null;
  creditMinimum: { credits: EnteredNumber; from: { year: EnteredNumber; number: EnteredNumber } } | null;
  isInternship: boolean;
  directlyAfter: string | null;
}

export type FieldError = FieldErrorDto;
export type FieldErrorValues = FieldErrorValuesDto;
export type AffectedCurriculum = AffectedCurriculumDto;

export type ImportRowError = ImportRowErrorDto;
export type CatalogImportRow = CatalogImportRowDto;
export type CatalogImportPreview = CatalogImportPreviewDto;
export type GroupLinkImportPreview = GroupLinkImportPreviewDto;
export type ImportPreview = CatalogImportPreview | GroupLinkImportPreview;
export type ImportResult = ImportResultDto;
export type ImportFileType = ImportResult['fileType'];
export const IMPORT_FILE_TYPES = ['catalog_courses', 'group_links'] as const satisfies readonly ImportFileType[];

export const IMPORT_HEADERS: Record<ImportFileType, readonly string[]> = {
  catalog_courses: ['code', 'name_vi', 'name_en', 'credits', 'theory_periods', 'lab_periods', 'exercise_periods', 'project_periods'],
  group_links: ['requirement_group_name', 'course_code'],
};

export const BYTES_PER_KIB = 1024;
export const BYTES_PER_MIB = 1024 * BYTES_PER_KIB;

export const IMPORT_MAX_BYTES = BYTES_PER_MIB;
export const IMPORT_MAX_RECORDS = 1000;
export const IMPORT_MAX_ALL_RECORDS = 2 * IMPORT_MAX_RECORDS;
export const SIGNED_OUT_BODY_MAX_KIB = 100;

const cohortPath = (cohort: CohortRef) => `/admin/programs/${segment(cohort.programId)}/cohorts/${segment(cohort.curriculumId)}`;
const groupPath = (cohort: CohortRef, groupId: string) => `${cohortPath(cohort)}/requirement-groups/${segment(groupId)}`;
const rulePath = (cohort: CohortRef, courseCode: string) => `${cohortPath(cohort)}/courses/${segment(courseCode)}`;
const userPath = (userId: string) => `/admin/access/users/${segment(userId)}`;
const calendarEventsPath = (programId: string) => `/admin/programs/${segment(programId)}/calendar-events`;

export const fetchAdminPrograms = () => requestAsUser<AdminProgramList>('GET', '/admin/programs');

export const createProgram = (body: Entered<CreateProgramBody>) => requestAsUser<ProgramDetailsDto>('POST', '/admin/programs', { body });
export const updateProgram = (programId: string, body: Entered<UpdateProgramBody>) =>
  requestAsUser<ProgramDetailsDto>('PATCH', `/admin/programs/${segment(programId)}`, { body });
export const fetchCohorts = (programId: string) => requestAsUser<CohortListDto>('GET', `/admin/programs/${segment(programId)}/cohorts`);
export const createCohort = (programId: string, body: Entered<CreateCohortBody>) =>
  requestAsUser<CohortDetails>('POST', `/admin/programs/${segment(programId)}/cohorts`, { body });
export const fetchCohort = (cohort: CohortRef) => requestAsUser<CohortDetails>('GET', cohortPath(cohort));
export const updateCohort = (cohort: CohortRef, body: Entered<UpdateCohortBody>) => requestAsUser<CohortDetails>('PATCH', cohortPath(cohort), { body });

export const createGroup = (cohort: CohortRef, body: Entered<CreateGroupBody>) =>
  requestAsUser<RequirementGroupAdminDto>('POST', `${cohortPath(cohort)}/requirement-groups`, { body });
export const updateGroup = (cohort: CohortRef, groupId: string, body: Entered<UpdateGroupBody>) =>
  requestAsUser<RequirementGroupAdminDto>('PATCH', groupPath(cohort, groupId), { body });
export const deleteGroup = (cohort: CohortRef, groupId: string) => requestAsUser<void>('DELETE', groupPath(cohort, groupId));

export const linkCourse = (cohort: CohortRef, groupId: string, courseCode: string) =>
  requestAsUser<void>('PUT', `${groupPath(cohort, groupId)}/courses/${segment(courseCode)}`);
export const unlinkCourse = (cohort: CohortRef, groupId: string, courseCode: string) =>
  requestAsUser<void>('DELETE', `${groupPath(cohort, groupId)}/courses/${segment(courseCode)}`);

const seen = <T>(expected: T | undefined): { expected?: T } => (expected === undefined ? {} : { expected });

export const setPrerequisites = (cohort: CohortRef, courseCode: string, prerequisites: string[], expected?: string[] | null) =>
  requestAsUser<PrerequisitesDto>('PUT', `${rulePath(cohort, courseCode)}/prerequisites`, { body: { prerequisites, ...seen(expected) } satisfies SetPrerequisitesDto });
export const clearPrerequisites = (cohort: CohortRef, courseCode: string, expected?: string[] | null) =>
  requestAsUser<PrerequisitesDto>('DELETE', `${rulePath(cohort, courseCode)}/prerequisites`, { body: seen(expected) satisfies ExpectedPrerequisitesDto });

export const setOfferingTerms = (cohort: CohortRef, courseCode: string, terms: number[], expected?: number[] | null) =>
  requestAsUser<OfferingTermsDto>('PUT', `${rulePath(cohort, courseCode)}/offering-terms`, { body: { terms, ...seen(expected) } satisfies SetOfferingTermsDto });
export const clearOfferingTerms = (cohort: CohortRef, courseCode: string, expected?: number[] | null) =>
  requestAsUser<OfferingTermsDto>('DELETE', `${rulePath(cohort, courseCode)}/offering-terms`, { body: seen(expected) satisfies ExpectedTermsDto });

export const setRegistrationRule = (cohort: CohortRef, courseCode: string, rule: RegistrationRuleBody, expected?: RegistrationRule | null) =>
  requestAsUser<CourseRegistrationRuleDto>('PUT', `${rulePath(cohort, courseCode)}/registration-rule`, { body: { ...rule, ...seen(expected) } });
export const clearRegistrationRule = (cohort: CohortRef, courseCode: string, expected?: RegistrationRule | null) =>
  requestAsUser<CourseRegistrationRuleDto>('DELETE', `${rulePath(cohort, courseCode)}/registration-rule`, { body: seen(expected) satisfies ExpectedRegistrationRuleDto });

export const setGroupOptions = (cohort: CohortRef, groupId: string, options: string[][], expected?: string[][]) =>
  requestAsUser<GroupOptionsDto>('PUT', `${groupPath(cohort, groupId)}/options`, { body: { options, ...seen(expected) } satisfies SetGroupOptionsDto });

export const createCourse = (body: Entered<CreateCourseBody>) => requestAsUser<Course>('POST', '/admin/catalog/courses', { body });
export const updateCourse = (courseCode: string, body: Entered<UpdateCourseBody>) =>
  requestAsUser<Course>('PATCH', `/admin/catalog/courses/${segment(courseCode)}`, { body });
export const deleteCourse = (courseCode: string) => requestAsUser<void>('DELETE', `/admin/catalog/courses/${segment(courseCode)}`);

export const fetchAccessPrograms = () => requestAsUser<AccessProgramList>('GET', '/admin/access/programs');
export const fetchUserGrants = (userId: string) => requestAsUser<UserGrants>('GET', `${userPath(userId)}/grants`);
export const grantProgram = (userId: string, programId: string) =>
  requestAsUser<UserGrants>('PUT', `${userPath(userId)}/programs/${segment(programId)}`);
export const revokeProgram = (userId: string, programId: string) =>
  requestAsUser<UserGrants>('DELETE', `${userPath(userId)}/programs/${segment(programId)}`);
export const grantGlobal = (userId: string, permission: GlobalPermission) =>
  requestAsUser<UserGrants>('PUT', `${userPath(userId)}/global/${segment(permission)}`);
export const revokeGlobal = (userId: string, permission: GlobalPermission) =>
  requestAsUser<UserGrants>('DELETE', `${userPath(userId)}/global/${segment(permission)}`);

export const previewCatalogImport = (csv: string) =>
  requestAsUser<CatalogImportPreview>('POST', '/admin/catalog/imports/preview', { body: { csv } satisfies ImportPreviewRequestDto });
export const confirmCatalogImport = (csv: string, reviewVersion: string) =>
  requestAsUser<ImportResult>('POST', '/admin/catalog/imports/confirm', { body: { csv, reviewVersion } satisfies ImportConfirmRequestDto });
export const previewLinkImport = (cohort: CohortRef, csv: string) =>
  requestAsUser<GroupLinkImportPreview>('POST', `${cohortPath(cohort)}/imports/preview`, { body: { csv } satisfies ImportPreviewRequestDto });
export const confirmLinkImport = (cohort: CohortRef, csv: string, reviewVersion: string) =>
  requestAsUser<ImportResult>('POST', `${cohortPath(cohort)}/imports/confirm`, { body: { csv, reviewVersion } satisfies ImportConfirmRequestDto });

export const fetchProgramCalendar = (programCode: string) =>
  requestAsUser<AcademicCalendar>('GET', `/academic-calendar?program=${encodeURIComponent(programCode)}`);
export const createCalendarEvent = (programId: string, body: Entered<CreateCalendarEventBody>) =>
  requestAsUser<CalendarEvent>('POST', calendarEventsPath(programId), { body });
export const updateCalendarEvent = (programId: string, eventId: string, body: Entered<UpdateCalendarEventBody>) =>
  requestAsUser<CalendarEvent>('PATCH', `${calendarEventsPath(programId)}/${segment(eventId)}`, { body });
export const deleteCalendarEvent = (programId: string, eventId: string) =>
  requestAsUser<void>('DELETE', `${calendarEventsPath(programId)}/${segment(eventId)}`);
