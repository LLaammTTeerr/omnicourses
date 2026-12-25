import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_URL, HttpError } from '../api.js';
import { contractEnum } from '../testing/contract.js';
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
} from './api.js';
import { degreeAudit } from './testing/fixtures.js';

describe('degree audit types against the contract (F3, ADR 0013)', () => {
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
