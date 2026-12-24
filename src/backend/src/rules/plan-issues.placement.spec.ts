import { describe, expect, it } from 'vitest';
import type { CurriculumRules } from '../curriculum/curriculum-rules.js';
import type { Term } from '../terms/term.js';
import { canPlace, type PlacementFacts } from './plan-issues.js';
import { term, zzCurriculum, zzRegistrationRules } from './testing/fixtures.js';

describe('canPlace, the question the planner asks (ADR 0006)', () => {
  const place = (courseCode: string, at: Term, rules: Partial<CurriculumRules>, facts: Partial<PlacementFacts> = {}) =>
    canPlace({ rules: zzCurriculum(rules), passed: new Set(), takenTerms: () => [], registrationCreditsFor: () => 0, ...facts }, courseCode, at);
  const registrationRules = zzRegistrationRules();
  const needsCredits = new Map([['ZZA1', { ...registrationRules.get('ZZB2')!, earliest: null, creditMinimum: { credits: 20, from: term(2024, 1) } }]]);

  it.each<[string, () => boolean]>([
    ['a course whose rules are not recorded', () => place('ZZA1', term(2024, 1), {})],
    ['a course whose prerequisite is passed', () => place('ZZA2', term(2024, 2), { prerequisites: new Map([['ZZA2', ['ZZA1']]]) }, { passed: new Set(['ZZA1']) })],
    ['a course in the term right after the one it follows', () => place('ZZT3', term(2025, 3), { registrationRules }, { takenTerms: () => [term(2025, 2)] })],
    ['a course registered with enough credits', () => place('ZZA1', term(2024, 2), { registrationRules: needsCredits }, { registrationCreditsFor: () => 20 })],
  ])('allows %s', (_name, allowed) => {
    expect(allowed()).toBe(true);
  });

  it.each<[string, () => boolean]>([
    ['a prerequisite is not passed', () => place('ZZA2', term(2024, 2), { prerequisites: new Map([['ZZA2', ['ZZA1']]]) })],
    ['the course is not taught in the term', () => place('ZZA1', term(2024, 2), { offeringTerms: new Map([['ZZA1', [1]]]) })],
    ['the term is before the earliest one', () => place('ZZB2', term(2024, 2), { registrationRules })],
    ['the term is not right after the course it follows', () => place('ZZT3', term(2026, 1), { registrationRules }, { takenTerms: () => [term(2025, 2)] })],
    ['the credits are too few to register', () => place('ZZA1', term(2024, 2), { registrationRules: needsCredits }, { registrationCreditsFor: () => 19 })],
  ])('refuses when %s', (_name, allowed) => {
    expect(allowed()).toBe(false);
  });
});
