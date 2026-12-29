import type {
  AuditUnavailableDto,
  AuditWarningDto,
  CapViolationDto,
  CombinedMinimumCoverageDto,
  CourseCoverageDto,
  CourseRegistrationStatusDto,
  CreditCapsDto,
  CreditSummaryDto,
  DegreeAuditDto,
  GpaSummaryDto,
  GraduationConditionDto,
  GraduationStatusDto,
  GroupCoverageDto,
  GroupOptionCoverageDto,
  TermAttemptDto,
  TermCombinedMinimumCoverageDto,
  TermCourseCoverageDto,
  TermGroupCoverageDto,
  TermSummaryDto,
  TranscriptRowsDto,
  UnmatchedCourseDto,
} from '../api-contract.generated.js';
import { statusOf, type HttpError } from '../api.js';
import { requestAsUser } from '../auth/store.js';

export const COURSE_STATUSES = ['passed', 'in_progress', 'failed', 'not_taken', 'counted_in_other_group'] as const satisfies readonly CourseStatus[];
export type CourseStatus = CourseCoverage['status'];

export const CONDITION_STATUSES = ['met', 'not_met', 'not_checked'] as const satisfies readonly ConditionStatus[];
export type ConditionStatus = GraduationCondition['status'];

export const GRADUATION_CONDITION_KINDS = [
  'requirement_group',
  'combined_minimum',
  'total_credits',
  'no_prosecution_or_suspension',
  'defence_education_certificate',
  'foreign_language_standard',
  'it_standard',
  'study_time_limit',
] as const satisfies readonly GraduationConditionKind[];
export type GraduationConditionKind = GraduationCondition['kind'];

export const CLASSIFICATIONS = ['excellent', 'very_good', 'good', 'fairly_good', 'average', 'weak', 'poor'] as const satisfies readonly Classification[];
export type Classification = NonNullable<GpaSummary['classification']>;

export const TERM_KINDS = ['main', 'summer'] as const satisfies readonly TermKind[];
export type TermKind = NonNullable<TermSummary['kind']>;

export const CAP_RULES = ['below_minimum', 'above_maximum'] as const satisfies readonly CapRule[];
export type CapRule = CapViolation['rule'];

export const AUDIT_WARNING_CODES = ['credits_differ', 'same_term_attempts', 'not_in_curriculum'] as const satisfies readonly AuditWarningCode[];
export type AuditWarningCode = AuditWarning['code'];

export type CourseCoverage = CourseCoverageDto;
export type GroupOptionCoverage = GroupOptionCoverageDto;
export type GroupCoverage = GroupCoverageDto;
export type TermCourseCoverage = TermCourseCoverageDto;
export type TermGroupCoverage = TermGroupCoverageDto;
export type CombinedMinimumCoverage = CombinedMinimumCoverageDto;
export type TermCombinedMinimumCoverage = TermCombinedMinimumCoverageDto;
export type UnmatchedCourse = UnmatchedCourseDto;
export type CreditSummary = CreditSummaryDto;
export type GpaSummary = GpaSummaryDto;
export type CreditCaps = CreditCapsDto;
export type CapViolation = CapViolationDto;
export type TermAttempt = TermAttemptDto;
export type TermSummary = TermSummaryDto;
export type GraduationCondition = GraduationConditionDto;
export type GraduationStatus = GraduationStatusDto;
export type AuditWarning = AuditWarningDto;
export type CourseRegistrationStatus = CourseRegistrationStatusDto;

export const REGISTRATION_CREDIT_STATUSES = ['met', 'not_met'] as const satisfies readonly RegistrationCreditStatus[];
export type RegistrationCreditStatus = NonNullable<CourseRegistrationStatus['creditStatus']>;

export type DegreeAudit = DegreeAuditDto;

export const AUDIT_UNAVAILABLE_CODES = ['onboarding_required', 'curriculum_not_found'] as const satisfies readonly AuditUnavailableCode[];
export type AuditUnavailableCode = AuditUnavailable['code'];

export type AuditUnavailable = AuditUnavailableDto;

export type AuditOutcome = { status: 'ready'; audit: DegreeAudit } | { status: AuditUnavailableCode };

const isUnavailableCode = (code: string | null): code is AuditUnavailableCode => (AUDIT_UNAVAILABLE_CODES as readonly (string | null)[]).includes(code);

export async function fetchAudit(): Promise<AuditOutcome> {
  try {
    return { status: 'ready', audit: await requestAsUser<DegreeAudit>('GET', '/users/me/audit') };
  } catch (e) {
    const code = statusOf(e) === 409 ? (e as HttpError).code : null;
    if (isUnavailableCode(code)) return { status: code };
    throw e;
  }
}

export const previewAudit = (rows: TranscriptRowsDto['rows']) => requestAsUser<DegreeAudit>('POST', '/users/me/audit/preview', { body: { rows } satisfies TranscriptRowsDto });
