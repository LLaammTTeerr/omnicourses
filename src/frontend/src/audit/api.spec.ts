import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_URL, HttpError } from '../api.js';
import { contractEnum, contractNullable, contractShape, nullableKeys, type Shape } from '../testing/contract.js';
import { signedInPinia } from '../testing/signed-in.js';
import { mockApi, status } from '../testing/fetch.js';
import {
  AUDIT_UNAVAILABLE_CODES,
  AUDIT_WARNING_CODES,
  CAP_RULES,
  CLASSIFICATIONS,
  CONDITION_STATUSES,
  COURSE_STATUSES,
  fetchAudit,
  GRADUATION_CONDITION_KINDS,
  REGISTRATION_CREDIT_STATUSES,
  TERM_KINDS,
  type AuditUnavailable,
  type AuditWarning,
  type CapViolation,
  type CombinedMinimumCoverage,
  type CourseCoverage,
  type CourseRegistrationStatus,
  type CreditCaps,
  type CreditSummary,
  type DegreeAudit,
  type GpaSummary,
  type GraduationCondition,
  type GraduationStatus,
  type GroupCoverage,
  type GroupOptionCoverage,
  type TermAttempt,
  type TermCombinedMinimumCoverage,
  type TermCourseCoverage,
  type TermGroupCoverage,
  type TermSummary,
  type UnmatchedCourse,
} from './api.js';
import { degreeAudit } from './testing/fixtures.js';

const all = <T extends string>(keys: readonly T[]) => Object.fromEntries(keys.map((key) => [key, 'required'])) as Record<T, 'required'>;

describe('degree audit types against the contract (F3, ADR 0013)', () => {
  it.each([
    [
      'CourseCoverageDto',
      all(['code', 'nameVi', 'nameEn', 'credits', 'countsTowardTotal', 'countsTowardGpa', 'status', 'result', 'grade', 'countedInGroupId']) satisfies Shape<CourseCoverage>,
    ],
    [
      'GroupCoverageDto',
      all([
        'id',
        'name',
        'nameEn',
        'kind',
        'requiredCredits',
        'passedCredits',
        'inProgressCredits',
        'overflowInCredits',
        'overflowOutCredits',
        'overflowToGroupId',
        'remainingCredits',
        'met',
        'options',
        'courses',
      ]) satisfies Shape<GroupCoverage>,
    ],
    ['GroupOptionCoverageDto', all(['courseCodes', 'passed', 'started']) satisfies Shape<GroupOptionCoverage>],
    ['CourseRegistrationStatusDto', all(['courseCode', 'isInternship', 'earliestTerm', 'directlyAfterCourseCode', 'creditMinimum', 'creditMinimumFrom', 'credits', 'creditStatus', 'citation']) satisfies Shape<CourseRegistrationStatus>],
    [
      'CombinedMinimumCoverageDto',
      all(['id', 'name', 'creditsMin', 'officialNotes', 'groupIds', 'credits', 'inProgressCredits', 'remainingCredits', 'met']) satisfies Shape<CombinedMinimumCoverage>,
    ],
    ['UnmatchedCourseDto', all(['code', 'name', 'credits', 'result', 'grade', 'passed', 'inProgress']) satisfies Shape<UnmatchedCourse>],
    ['CreditSummaryDto', all(['accumulated', 'towardTotal', 'inProgressTowardTotal', 'totalRequired', 'remaining', 'yearLevel']) satisfies Shape<CreditSummary>],
    ['GpaSummaryDto', all(['average', 'accumulatedAverage', 'accumulatedAverageFourPoint', 'classification', 'gradedCredits']) satisfies Shape<GpaSummary>],
    ['CreditCapsDto', all(['min', 'max']) satisfies Shape<CreditCaps>],
    ['CapViolationDto', all(['rule', 'credits', 'limit', 'citation', 'petition']) satisfies Shape<CapViolation>],
    [
      'TermSummaryDto',
      all([
        'term',
        'kind',
        'credits',
        'loadCredits',
        'passedCredits',
        'average',
        'accumulatedAverage',
        'cumulativeAccumulatedAverage',
        'cumulativeAccumulatedAverageChange',
        'cumulativeAccumulatedCredits',
        'cumulativeTowardTotal',
        'cumulativeYearLevel',
        'cumulativeClassification',
        'cumulativeRemaining',
        'cumulativeGroups',
        'cumulativeCombinedMinimums',
        'failedCourseCodes',
        'inProgressCourseCodes',
        'caps',
        'capViolations',
        'attempts',
      ]) satisfies Shape<TermSummary>,
    ],
    ['TermCourseCoverageDto', all(['code', 'credits', 'status', 'grade']) satisfies Shape<TermCourseCoverage>],
    ['TermGroupCoverageDto', all(['id', 'passedCredits', 'inProgressCredits', 'overflowInCredits', 'remainingCredits', 'courses']) satisfies Shape<TermGroupCoverage>],
    ['TermCombinedMinimumCoverageDto', all(['id', 'credits', 'inProgressCredits', 'remainingCredits']) satisfies Shape<TermCombinedMinimumCoverage>],
    ['TermAttemptDto', all(['code', 'name', 'credits', 'result', 'grade', 'passed', 'inProgress', 'requirementGroupId']) satisfies Shape<TermAttempt>],
    ['GraduationConditionDto', all(['id', 'kind', 'subjectId', 'description', 'citation', 'status']) satisfies Shape<GraduationCondition>],
    ['GraduationStatusDto', all(['status', 'met', 'unmet', 'notChecked']) satisfies Shape<GraduationStatus>],
    ['AuditWarningDto', all(['code', 'courseCode', 'message', 'transcriptCredits', 'curriculumCredits']) satisfies Shape<AuditWarning>],
    [
      'DegreeAuditDto',
      all([
        'programCode',
        'trainingType',
        'cohortYear',
        'curriculumCode',
        'asOfTerm',
        'credits',
        'gpa',
        'terms',
        'groups',
        'combinedMinimums',
        'unmatchedCourses',
        'registration',
        'graduation',
        'warnings',
      ]) satisfies Shape<DegreeAudit>,
    ],
    ['AuditUnavailableDto', all(['statusCode', 'code', 'message']) satisfies Shape<AuditUnavailable>],
  ])('has the fields of %s', (schema, shape) => {
    expect(contractShape(schema)).toEqual(shape);
  });

  it.each([
    ['CourseCoverageDto', 'status', COURSE_STATUSES],
    ['TermCourseCoverageDto', 'status', COURSE_STATUSES],
    ['GraduationConditionDto', 'status', CONDITION_STATUSES],
    ['GraduationConditionDto', 'kind', GRADUATION_CONDITION_KINDS],
    ['GpaSummaryDto', 'classification', [...CLASSIFICATIONS, null]],
    ['TermSummaryDto', 'kind', [...TERM_KINDS, null]],
    ['TermSummaryDto', 'cumulativeClassification', [...CLASSIFICATIONS, null]],
    ['TermSummaryDto', 'cumulativeYearLevel', [1, 2, 3, 4]],
    ['CapViolationDto', 'rule', CAP_RULES],
    ['AuditWarningDto', 'code', AUDIT_WARNING_CODES],
    ['AuditUnavailableDto', 'code', AUDIT_UNAVAILABLE_CODES],
    ['CourseRegistrationStatusDto', 'creditStatus', [...REGISTRATION_CREDIT_STATUSES, null]],
    ['GraduationStatusDto', 'status', ['done', 'not_yet']],
    ['CreditSummaryDto', 'yearLevel', [1, 2, 3, 4]],
  ] as const)('has the values of %s.%s', (schema, property, values) => {
    expect([...values].sort()).toEqual(contractEnum(schema, property));
  });

  it('lets only the subject of a graduation condition be null, as the contract does', () => {
    expect(contractNullable('GraduationConditionDto')).toEqual(nullableKeys<GraduationCondition>({ subjectId: true }));
  });

  it('gives a registration rule with no credit minimum no minimum, no credits and no status, as the contract does', () => {
    expect(contractNullable('CourseRegistrationStatusDto')).toEqual(
      nullableKeys<CourseRegistrationStatus>({ creditMinimum: true, creditMinimumFrom: true, creditStatus: true, credits: true, directlyAfterCourseCode: true, earliestTerm: true }),
    );
  });
});

describe('fetchAudit', () => {
  beforeEach(() => signedInPinia());
  afterEach(() => vi.restoreAllMocks());

  it('reads the signed-in student’s audit with their token', async () => {
    const audit = degreeAudit();
    const fetch = mockApi({ 'GET /users/me/audit': audit });
    await expect(fetchAudit()).resolves.toEqual({ status: 'ready', audit });
    expect(fetch).toHaveBeenCalledWith(`${API_URL}/users/me/audit`, expect.objectContaining({ method: 'GET', headers: { Authorization: 'Bearer zz-token' } }));
  });

  it.each(AUDIT_UNAVAILABLE_CODES)('answers a 409 %s as a state of the account, not a failure', async (code) => {
    mockApi({ 'GET /users/me/audit': status(409, { statusCode: 409, code, message: 'Synthetic reason' }) });
    await expect(fetchAudit()).resolves.toEqual({ status: code });
  });

  it('fails on a 409 it does not know, and on any other error', async () => {
    mockApi({ 'GET /users/me/audit': status(409, { statusCode: 409, code: 'something_else', message: 'x' }) });
    await expect(fetchAudit()).rejects.toBeInstanceOf(HttpError);
    vi.restoreAllMocks();
    mockApi({ 'GET /users/me/audit': status(401) });
    await expect(fetchAudit()).rejects.toMatchObject({ status: 401 });
    vi.restoreAllMocks();
    signedInPinia();
    mockApi({ 'GET /users/me/audit': status(500) });
    await expect(fetchAudit()).rejects.toMatchObject({ status: 500 });
  });
});
