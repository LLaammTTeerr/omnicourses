import { describe, expect, it } from 'vitest';
import { PLANNER_MESSAGES } from '../plans/messages.js';
import type { Term } from '../terms.js';
import type { SharedCurriculum, SharedPlan } from './api.js';
import { SHARING_MESSAGES } from './messages.js';
import { buildRowViews, curriculumMeta } from './view.js';

const planner = PLANNER_MESSAGES.en;
const sharing = SHARING_MESSAGES.en;
const TERM: Term = { year: 2026, number: 1 };

const CURRICULUM: SharedCurriculum = {
  code: 'ZZ2024',
  cohortYear: 2024,
  nameVi: 'Cử nhân thử nghiệm',
  nameEn: 'Test bachelor',
  program: { code: 'ZZP', nameVi: 'Chương trình thử', nameEn: 'Test program' },
};

const sharedPlan = (): SharedPlan => ({
  name: 'Plan',
  ownerName: null,
  curriculum: CURRICULUM,
  updatedAt: '2026-11-25T14:20:00.000Z',
  terms: [{ term: TERM, kind: 'main', credits: 4, caps: { min: 10, max: 22 }, placements: [{ kind: 'course', courseCode: 'ZZ101', nameVi: 'Môn một', nameEn: null, credits: 4, requirementGroupName: null, requirementGroupNameEn: null }] }],
  issues: [],
  issueCodesNotShown: [],
});

describe('the rows of a shared plan', () => {
  it('gives a slot of a group no colour rule names the elective colour', () => {
    const plan = sharedPlan();
    plan.terms[0]!.placements.push({ kind: 'slot', courseCode: null, nameVi: null, nameEn: null, credits: 4, requirementGroupName: 'Nhóm thử', requirementGroupNameEn: null });
    expect(buildRowViews(plan, 'en', planner)[0]!.tiles[1]!.colour).toBe('elec');
  });

  it('does not mark the credits of a term with no issue of its own as a lower bound', () => {
    expect(buildRowViews(sharedPlan(), 'en', planner)[0]!.atLeast).toBe(false);
  });
});

describe('the curriculum line of a shared plan', () => {
  it('reads a program with no English name', () => {
    const noEnglish = { ...CURRICULUM, program: { ...CURRICULUM.program, nameEn: null } };
    expect(curriculumMeta(noEnglish, 'en', sharing)).toBe(['Chương trình thử (ZZP)', sharing.cohort(2024), sharing.curriculumCode('ZZ2024'), 'Test bachelor'].join(' · '));
  });
});
