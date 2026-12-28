import { describe, expect, it } from 'vitest';
import { FIXED_CONDITION_VI } from '../../../backend/src/advisor/engine-facts.js';
import { CAP_RULES, checkTermLoad } from '../../../backend/src/rules/credit-caps.js';
import type { GraduationCondition } from './api.js';
import { AUDIT_MESSAGES } from './messages.js';
import { conditionAnchor, conditionFor, conditionLabel, coursesOf, formatAverage, formatGrade, groupBlocks, groupName, hasPassedCreditsLeftOut, inSchoolCheckOrder, passedByGroup, pendingNote, withoutOwnCondition, withoutOwnRow } from './present.js';
import { COMBINED, course, degreeAudit, group, GROUP_A, GROUP_C, GROUP_MATH } from './testing/fixtures.js';

const OPAQUE_ID = 'zz-opaque-id';
const m = AUDIT_MESSAGES.en;

const opaque = (kind: GraduationCondition['kind'], subjectId: string | null): GraduationCondition => ({
  id: OPAQUE_ID,
  kind,
  subjectId,
  description: 'The API’s own words',
  citation: 'QĐ 1175/QĐ-KHTN Điều 17.3.b',
  status: 'not_met',
});

describe('graduation conditions read by kind and subject, never by id (#266)', () => {
  const audit = degreeAudit();

  it('names a group, a combined minimum and the cohort total from the audit', () => {
    expect(conditionLabel(audit, opaque('requirement_group', GROUP_A), m, 'vi')).toBe('Kiến thức Computer Science (A): bắt buộc');
    expect(conditionLabel(audit, opaque('combined_minimum', COMBINED), m, 'vi')).toBe(m.combinedCondition('Tự chọn Computer Science (C)', 12));
    expect(conditionLabel(audit, opaque('total_credits', null), m, 'vi')).toBe(m.totalCondition(audit.credits.totalRequired));
    expect(conditionLabel(audit, opaque('foreign_language_standard', null), m, 'vi')).toBe(m.conditions.foreign_language_standard);
  });

  it('names a group in English on the English screen when it has an English name (#747)', () => {
    const named = { ...audit, groups: audit.groups.map((g) => (g.id === GROUP_A ? { ...g, nameEn: 'Computer Science (A): compulsory' } : g)) };
    expect(conditionLabel(named, opaque('requirement_group', GROUP_A), AUDIT_MESSAGES.en, 'en')).toBe('Computer Science (A): compulsory');
    expect(conditionLabel(named, opaque('requirement_group', GROUP_A), m, 'vi')).toBe('Kiến thức Computer Science (A): bắt buộc');
    expect(groupName(named, GROUP_A, 'en')).toBe('Computer Science (A): compulsory');
  });

  it('falls back on the API’s words when the subject is not in the audit', () => {
    expect(conditionLabel(audit, opaque('requirement_group', 'zz-gone'), m, 'vi')).toBe('The API’s own words');
    expect(conditionLabel(audit, opaque('combined_minimum', 'zz-gone'), m, 'vi')).toBe('The API’s own words');
  });

  it('links a group and a combined minimum to their section, and the rest to the graduation summary', () => {
    expect(conditionAnchor(opaque('requirement_group', GROUP_A))).toBe(`#group-${GROUP_A}`);
    expect(conditionAnchor(opaque('combined_minimum', COMBINED))).toBe(`#combined-${COMBINED}`);
    expect(conditionAnchor(opaque('total_credits', null))).toBe('#graduation');
    expect(conditionAnchor(opaque('it_standard', null))).toBe('#graduation');
  });

  it('links a condition with no subject, or of a kind with no section, to the graduation summary', () => {
    expect(conditionAnchor(opaque('requirement_group', null))).toBe('#graduation');
    expect(conditionAnchor(opaque('it_standard', GROUP_A))).toBe('#graduation');
  });

  it('finds the condition of a group or a combined minimum by kind and subject', () => {
    expect(conditionFor(audit, 'requirement_group', GROUP_MATH)).toMatchObject({ kind: 'requirement_group', subjectId: GROUP_MATH, status: 'met' });
    expect(conditionFor(audit, 'combined_minimum', COMBINED)).toMatchObject({ kind: 'combined_minimum', subjectId: COMBINED, status: 'not_met' });
    expect(conditionFor(audit, 'combined_minimum', GROUP_MATH)).toBeNull();
    expect(withoutOwnCondition(audit, audit.groups.find((g) => g.id === GROUP_C)!)).toBe(true);
    expect(withoutOwnCondition(audit, audit.groups.find((g) => g.id === GROUP_A)!)).toBe(false);
  });
});

describe('the conditions the engine cannot check', () => {
  it('read the same in a Vietnamese advisor answer as on the audit screen (#466)', () => {
    expect(FIXED_CONDITION_VI).toEqual(AUDIT_MESSAGES.vi.conditions);
  });
});

describe('the route of a cap violation (#510)', () => {
  const ADVANCED_2024 = { trainingType: 'advanced' as const, cohortYear: 2024 };
  const MAIN_TERM = { year: 2025, number: 1 as const };
  const LOADS = { below_minimum: [4], above_maximum: [4, 4, 4, 4, 4, 4] } as const;

  it.each(CAP_RULES)('words %s in English exactly as the engine does', (rule) => {
    const [violation] = checkTermLoad(ADVANCED_2024, MAIN_TERM, LOADS[rule].map((credits) => ({ credits }))).violations;
    expect(violation?.rule).toBe(rule);
    const { capRoutes, capPetitionCitation } = AUDIT_MESSAGES.en;
    expect(capRoutes[rule].replace(/\.$/, ` (${capPetitionCitation}).`)).toBe(violation?.petition);
  });

  it.each(CAP_RULES)('words %s in Vietnamese without an English sentence', (rule) => {
    expect(AUDIT_MESSAGES.vi.capRoutes[rule]).not.toMatch(/\b(Allowed|petition|approves)\b/);
    expect(AUDIT_MESSAGES.vi.capRoutes[rule]).not.toContain('QĐ');
  });
});

describe('hasPassedCreditsLeftOut', () => {
  const term = degreeAudit().terms[0]!;
  const graded = term.attempts[2]!;
  const failed = { ...graded, code: 'ZZ202', name: 'Test course ZZ202', grade: 4, passed: false };
  const inProgress = { ...graded, code: 'ZZ203', name: 'Test course ZZ203', result: 'in_progress' as const, grade: null, passed: false, inProgress: true };

  it.each([
    { label: 'a lower total', summary: { ...term, passedCredits: term.passedCredits - 1 }, expected: true },
    { label: 'an equal total', summary: term, expected: false },
    { label: 'a failed attempt', summary: { ...term, attempts: [...term.attempts, failed] }, expected: false },
    { label: 'an in-progress attempt', summary: { ...term, attempts: [...term.attempts, inProgress] }, expected: false },
    { label: 'no attempts', summary: { ...term, passedCredits: 0, attempts: [] }, expected: false },
  ])('checks $label', ({ summary, expected }) => {
    expect(hasPassedCreditsLeftOut(summary)).toBe(expected);
  });
});

describe('groupBlocks', () => {
  const keys = (audit: ReturnType<typeof degreeAudit>) => groupBlocks(audit).map((block) => [block.groups.map(({ group }) => group.id), block.combined.map(({ id }) => id)]);

  it('keeps a combined minimum with the groups it spans, and gives every other group a block of its own', () => {
    const audit = degreeAudit();
    expect(keys(audit)).toEqual([[[GROUP_A], []], [[GROUP_MATH], []], [[GROUP_C], [COMBINED]]]);
    const spanning = { ...audit, combinedMinimums: [{ ...audit.combinedMinimums[0]!, groupIds: [GROUP_A, GROUP_C] }] };
    expect(keys(spanning)).toEqual([[[GROUP_A, GROUP_C], [COMBINED]], [[GROUP_MATH], []]]);
  });

  it('still shows a combined minimum whose groups are not in the audit', () => {
    const audit = degreeAudit();
    expect(keys({ ...audit, combinedMinimums: [{ ...audit.combinedMinimums[0]!, groupIds: ['zz-gone'] }] }).at(-1)).toEqual([[], [COMBINED]]);
  });
});

describe('coursesOf', () => {
  const codes = (kind: 'compulsory' | 'elective') => {
    const courses = [course('ZZ1', { status: 'passed' }), course('ZZ2'), course('ZZ3', { status: 'in_progress' }), course('ZZ4', { status: 'failed' }), course('ZZ5', { status: 'counted_in_other_group' })];
    const { open, rest } = coursesOf(group(GROUP_A, 'A', { kind, courses }));
    return [open.map(({ code }) => code), rest.map(({ code }) => code)];
  };

  it('puts what needs work first; a course not taken is work only in a compulsory group', () => {
    expect(codes('compulsory')).toEqual([['ZZ4', 'ZZ3', 'ZZ2'], ['ZZ1', 'ZZ5']]);
    expect(codes('elective')).toEqual([['ZZ4', 'ZZ3'], ['ZZ2', 'ZZ1', 'ZZ5']]);
  });
});

describe('coursesOf, for courses outside the graduation total', () => {
  it('lists them after the courses that count, whatever their status', () => {
    const courses = [course('ZZ1', { status: 'failed', countsTowardTotal: false }), course('ZZ2'), course('ZZ3', { status: 'passed', countsTowardTotal: false }), course('ZZ4', { status: 'passed' })];
    const { open, rest } = coursesOf(group(GROUP_A, 'A', { courses }));
    expect([open.map(({ code }) => code), rest.map(({ code }) => code)]).toEqual([['ZZ2', 'ZZ1'], ['ZZ4', 'ZZ3']]);
  });
});

describe('inSchoolCheckOrder', () => {
  it('puts what a student can act on first, discipline last, and an unknown condition after them', () => {
    const kinds = ['zz_new', 'no_prosecution_or_suspension', 'study_time_limit', 'it_standard', 'foreign_language_standard'] as GraduationCondition['kind'][];
    expect(inSchoolCheckOrder(kinds.map((kind) => opaque(kind, null))).map(({ kind }) => kind)).toEqual(['foreign_language_standard', 'it_standard', 'study_time_limit', 'no_prosecution_or_suspension', 'zz_new']);
  });
});

describe('passedByGroup', () => {
  it('splits the total by group only when the groups add up to it', () => {
    const audit = degreeAudit();
    expect(passedByGroup(audit).map(({ value, tone }) => [value, tone])).toEqual([[4, 'core'], [4, 'math'], [0, 'elec']]);
    expect(passedByGroup({ ...audit, credits: { ...audit.credits, towardTotal: 7 } })).toEqual([{ key: 'passed', value: 7, tone: 'neutral' }]);
  });
});

describe('pendingNote', () => {
  it.each([
    [4, 0, null],
    [4, 3, '3 in progress'],
    [0, 3, 'Waiting on 3 credits'],
    [0, 0, 'Still needed'],
  ])('with %i left and %i in progress says %s', (remainingCredits, inProgressCredits, note) => {
    expect(pendingNote({ remainingCredits, inProgressCredits }, m)).toBe(note);
  });
});

describe('withoutOwnRow', () => {
  it('drops the conditions a group row or the total already shows, and keeps one whose subject is gone', () => {
    const audit = degreeAudit();
    expect(withoutOwnRow(audit, audit.graduation.unmet)).toEqual([]);
    const unknownTotal = { ...audit, credits: { ...audit.credits, totalRequired: null } };
    expect(withoutOwnRow(unknownTotal, audit.graduation.unmet).map(({ kind }) => kind)).toEqual(['total_credits']);
    expect(withoutOwnRow(audit, [opaque('requirement_group', 'zz-gone')])).toHaveLength(1);
  });
});

describe('formatAverage and formatGrade', () => {
  it('writes an average with two decimals and a grade with at least one, in each language', () => {
    expect([formatAverage(7.125, 'en'), formatAverage(8, 'vi')]).toEqual(['7.13', '8,00']);
    expect([formatGrade(8, 'en'), formatGrade(7.25, 'vi')]).toEqual(['8.0', '7,25']);
  });

  it('writes a dash when there is none', () => {
    expect([formatAverage(null, 'en'), formatGrade(null, 'vi')]).toEqual(['–', '–']);
  });
});
