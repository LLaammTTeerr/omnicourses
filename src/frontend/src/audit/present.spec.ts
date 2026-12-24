import { describe, expect, it } from 'vitest';
import { FIXED_CONDITION_VI } from '../../../backend/src/advisor/engine-facts.js';
import { CAP_RULES, checkTermLoad } from '../../../backend/src/rules/credit-caps.js';
import type { GraduationCondition } from './api.js';
import { AUDIT_MESSAGES } from './messages.js';
import { combinedNamesOf, conditionAnchor, conditionFor, conditionLabel, formatScore, groupName, hasPassedCreditsLeftOut, notPassedByStatus, share, withoutOwnCondition } from './present.js';
import { COMBINED, degreeAudit, GROUP_A, GROUP_C, GROUP_MATH } from './testing/fixtures.js';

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
    expect(conditionLabel(audit, opaque('combined_minimum', COMBINED), m, 'vi')).toBe(m.combinedCondition('Kiến thức tự chọn', 12));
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
    expect(AUDIT_MESSAGES.en.capRoutes[rule]).toBe(violation?.petition);
  });

  it.each(CAP_RULES)('words %s in Vietnamese without an English sentence', (rule) => {
    expect(AUDIT_MESSAGES.vi.capRoutes[rule]).not.toMatch(/\b(Allowed|petition|approves)\b/);
    expect(AUDIT_MESSAGES.vi.capRoutes[rule]).toContain('QĐ 1175/QĐ-KHTN Điều 7.2.b');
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

describe('combinedNamesOf', () => {
  it('names the combined minimums a group counts toward, and none for a group outside them', () => {
    const audit = degreeAudit();
    expect(combinedNamesOf(audit, GROUP_C)).toEqual(['Kiến thức tự chọn']);
    expect(combinedNamesOf(audit, GROUP_A)).toEqual([]);
  });
});

describe('notPassedByStatus', () => {
  const groups = degreeAudit().groups;
  const groupOf = (id: string) => groups.find((g) => g.id === id)!;

  it('lists the not-passed courses of a compulsory group by status, leaving out empty statuses', () => {
    expect(notPassedByStatus(groupOf(GROUP_A))).toEqual([{ status: 'failed', codes: ['ZZ202'] }]);
  });

  it('lists nothing for an elective group, even with a course in progress', () => {
    expect(notPassedByStatus(groupOf(GROUP_C))).toEqual([]);
  });
});

describe('share', () => {
  it.each([
    { part: 3, whole: 12, percent: 25 },
    { part: 20, whole: 10, percent: 100 },
    { part: -1, whole: 4, percent: 0 },
    { part: 5, whole: 0, percent: 0 },
    { part: 5, whole: null, percent: 0 },
    { part: -2, whole: -4, percent: 0 },
  ])('shows $part of $whole as $percent %', ({ part, whole, percent }) => {
    expect(share(part, whole)).toBe(percent);
  });
});

describe('formatScore', () => {
  it('writes a score with at most two decimals, in each language', () => {
    expect(formatScore(7.125, 'en')).toBe('7.13');
    expect(formatScore(7.5, 'vi')).toBe('7,5');
  });

  it('writes no score when there is none', () => {
    expect(formatScore(null, 'en')).toBeNull();
  });
});
