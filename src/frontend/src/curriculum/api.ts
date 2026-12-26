import type {
  CourseDetailDto,
  CourseDto,
  CourseMembershipDto,
  CourseStandingDto,
  CurriculumCourseDto,
  CurriculumDto,
  CurriculumStandingDto,
  ProgramDto,
  ProgramListDto,
  ProgramSummaryDto,
  RegistrationCreditMinimumDto,
  RegistrationRuleDto,
  RequirementGroupDto,
  StudyTermDto,
} from '../api-contract.generated.js';
import { segment } from '../api.js';
import { requestAsUser } from '../auth/store.js';

export const TRAINING_TYPES = ['advanced', 'joint', 'high_quality', 'standard'] as const satisfies readonly TrainingType[];
export type TrainingType = NonNullable<ProgramSummary['trainingType']>;

export type ProgramSummary = ProgramSummaryDto;
export type Program = ProgramDto;
export type ProgramList = ProgramListDto;
export type Course = CourseDto;
export type StudyTerm = StudyTermDto;
export type RegistrationCreditMinimum = RegistrationCreditMinimumDto;
export type RegistrationRule = RegistrationRuleDto;
export type CurriculumCourse = CurriculumCourseDto;

export const REQUIREMENT_GROUP_KINDS = ['compulsory', 'elective'] as const satisfies readonly RequirementGroupKind[];
export type RequirementGroupKind = RequirementGroup['kind'];

export type RequirementGroup = RequirementGroupDto;
export type Curriculum = CurriculumDto;
export type CourseMembership = CourseMembershipDto;
export type CourseDetail = CourseDetailDto;

export const TRANSCRIPT_COURSE_STATUSES = ['passed', 'in_progress', 'failed'] as const satisfies readonly TranscriptCourseStatus[];
export type TranscriptCourseStatus = NonNullable<CourseStanding['transcriptStatus']>;

export const COURSE_READINESS_STATES = ['available', 'locked'] as const satisfies readonly CourseReadiness[];
export type CourseReadiness = NonNullable<CourseStanding['readiness']>;

export type CourseStanding = CourseStandingDto;
export type CurriculumStanding = CurriculumStandingDto;

export const fetchPrograms = () => requestAsUser<ProgramList>('GET', '/programs');

export const fetchCurriculum = (program: string, cohort: number) =>
  requestAsUser<Curriculum>('GET', `/programs/${segment(program)}/curricula/${cohort}`);

export const fetchCurriculumStanding = (program: string, cohort: number) =>
  requestAsUser<CurriculumStanding>('GET', `/programs/${segment(program)}/curricula/${cohort}/standing`);

export const fetchCourse = (code: string) => requestAsUser<CourseDetail>('GET', `/courses/${segment(code)}`);
