import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_URL } from '../api.js';
import { contractEnum } from '../testing/contract.js';
import { signedInPinia } from '../testing/signed-in.js';
import { TERM_NUMBERS } from '../terms.js';
import {
  COURSE_READINESS_STATES,
  fetchCourse,
  fetchCurriculum,
  fetchCurriculumStanding,
  REQUIREMENT_GROUP_KINDS,
  TRAINING_TYPES,
  TRANSCRIPT_COURSE_STATUSES,
} from './api.js';
import { restoreMocksAfterCheckingCalls } from '../testing/fetch.js';

describe('curriculum types against the contract (F4, ADR 0005)', () => {
  it('has the term numbers of a term of study in the contract', () => {
    expect([...TERM_NUMBERS].sort()).toEqual(contractEnum('StudyTermDto', 'number'));
  });

  it('has the group kinds of the contract', () => {
    expect([...REQUIREMENT_GROUP_KINDS].sort()).toEqual(contractEnum('RequirementGroupDto', 'kind'));
  });

  it('has the training types and course standing enums of the contract', () => {
    expect([...TRAINING_TYPES, null].sort()).toEqual(contractEnum('ProgramSummaryDto', 'trainingType'));
    expect([...TRANSCRIPT_COURSE_STATUSES, null].sort()).toEqual(contractEnum('CourseStandingDto', 'transcriptStatus'));
    expect([...COURSE_READINESS_STATES, null].sort()).toEqual(contractEnum('CourseStandingDto', 'readiness'));
  });
});

describe('curriculum addresses', () => {
  beforeEach(() => signedInPinia());
  afterEach(() => restoreMocksAfterCheckingCalls());

  it('escapes what goes into the path and sends the token', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({}));
    await fetchCurriculum('A/B', 2024);
    await fetchCurriculumStanding('A/B', 2024);
    await fetchCourse('ZZ 101');
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      `${API_URL}/programs/A%2FB/curricula/2024`,
      `${API_URL}/programs/A%2FB/curricula/2024/standing`,
      `${API_URL}/courses/ZZ%20101`,
    ]);
    expect(fetch.mock.calls[0]![1]).toMatchObject({ method: 'GET', headers: { Authorization: 'Bearer zz-token' } });
  });
});
