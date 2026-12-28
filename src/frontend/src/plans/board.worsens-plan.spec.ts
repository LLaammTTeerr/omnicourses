import { describe, expect, it } from 'vitest';
import type { Term } from '../terms.js';
import type { PlanIssue } from './api.js';
import { attachIssues, worsensPlan } from './board.js';
import { issue, report } from './testing/fixtures.js';

const FROM: Term = { year: 2026, number: 3 };
const TO: Term = { year: 2027, number: 1 };
const ELSEWHERE: Term = { year: 2027, number: 2 };

const reported = (...issues: PlanIssue[]) => attachIssues([], report({ issues }));
const below = (term: Term, credits: number | null) => issue({ code: 'load_below_minimum', kind: 'flag', term, credits });
const above = (term: Term, credits: number | null) => issue({ code: 'load_above_maximum', kind: 'flag', term, credits });
const notOffered = issue({ code: 'not_offered', kind: 'violation', term: TO, courseCode: 'ZZ101' });
const notCovered = issue({ code: 'requirement_not_covered', kind: 'violation' });
const unrecorded = (term: Term, courseCode: string | null = 'ZZ101') => issue({ code: 'offering_terms_not_recorded', kind: 'unknown', term, courseCode });

describe('worsensPlan', () => {
  it.each([
    ['an issue the plan did not have', [], [notOffered], true],
    ['a plan-wide issue the plan did not have', [], [notCovered], true],
    ['the issues the plan already had', [notOffered, notCovered], [notOffered, notCovered], false],
    ['an issue that goes away', [notOffered], [], false],
    ['the term left behind falling further below the minimum', [below(FROM, 10)], [below(FROM, 6)], true],
    ['the term left behind staying as far below the minimum', [below(FROM, 10)], [below(FROM, 10)], false],
    ['the chosen term rising further above the maximum', [above(TO, 26)], [above(TO, 30)], true],
    ['the chosen term staying as far above the maximum', [above(TO, 26)], [above(TO, 26)], false],
    ['the chosen term getting closer to the minimum', [below(TO, 6)], [below(TO, 10)], false],
    ['another term, whose load the move does not change', [below(ELSEWHERE, 10)], [below(ELSEWHERE, 6)], false],
    ['a load that was not known before', [below(FROM, null)], [below(FROM, 6)], false],
    ['a load that is not known after', [below(FROM, 10)], [below(FROM, null)], false],
    ['an unknown the course carries from the term it leaves', [unrecorded(FROM)], [unrecorded(TO)], false],
    ['an unknown of a course that had none where it stood', [unrecorded(FROM, 'ZZ102')], [unrecorded(TO)], true],
    ['an unknown of the term itself, which no course carries', [unrecorded(FROM, null)], [unrecorded(TO, null)], true],
  ])('judges %s', (_name, before, after, worse) => {
    expect(worsensPlan(reported(...before), reported(...after), FROM, TO)).toBe(worse);
  });

  it('counts every issue as new when the plan has no report yet', () => {
    expect(worsensPlan(null, reported(notOffered), FROM, TO)).toBe(true);
    expect(worsensPlan(null, reported(), FROM, TO)).toBe(false);
  });

  it('has no term left behind when the course was not placed yet', () => {
    expect(worsensPlan(reported(below(FROM, 10)), reported(below(FROM, 6)), undefined, TO)).toBe(false);
  });
});
