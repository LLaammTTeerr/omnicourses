import { describe, expect, it } from 'vitest';
import type { Term } from '../terms.js';
import type { Placement, PlanIssue, PlanTerm } from './api.js';
import { addCourse, attachIssues, boardOf, boardWith, dropVerdict, issueId, PREVIEW_KEY, removeTile, sameTerms, sameTiles, type AttachedIssues } from './board.js';
import { course, issue, report } from './testing/fixtures.js';

const t = (year: number, number: 1 | 2 | 3): Term => ({ year, number });
const FIRST = t(2026, 1);
const SECOND = t(2026, 2);
const keys = () => {
  let n = 0;
  return () => n++;
};
const slot = (groupId: string, credits: number): Placement => ({ kind: 'slot', courseCode: null, requirementGroupId: groupId, credits });
const term = (at: Term, ...placements: Placement[]): PlanTerm => ({ term: at, placements });
const NEW_KEY = 99;

describe('comparing a saved plan with the board sent', () => {
  it('tells plans apart by the one field of a later placement that differs', () => {
    const differ = (a: Placement, b: Placement) => !sameTerms([term(FIRST, course('ZZ100'), a)], [term(FIRST, course('ZZ100'), b)]);
    expect([
      differ(course('ZZ101'), course('ZZ102')),
      differ(slot('g-elec', 4), slot('g-other', 4)),
      differ(slot('g-elec', 4), slot('g-elec', 3)),
      differ(slot('g-elec', 4), slot('g-elec', 4)),
    ]).toEqual([true, true, true, false]);
  });

  it('finds the same plan whatever order its terms come in', () => {
    expect(sameTerms([term(FIRST, course('ZZ101')), term(SECOND, course('ZZ102'))], [term(SECOND, course('ZZ102')), term(FIRST, course('ZZ101'))])).toBe(true);
  });

  it('tells plans apart by a term or a placement more, or by their second term alone', () => {
    const one = term(FIRST, course('ZZ101'));
    expect([
      sameTerms([one], [one, term(SECOND, course('ZZ102'))]),
      sameTerms([one], [term(FIRST, course('ZZ101'), course('ZZ102'))]),
      sameTerms([one, term(SECOND, course('ZZ102'))], [one, term(SECOND, course('ZZ103'))]),
    ]).toEqual([false, false, false]);
  });
});

describe('comparing two boards tile by tile', () => {
  const board = boardOf([term(FIRST, course('ZZ101')), term(SECOND, course('ZZ102'), course('ZZ103'))], [], keys());
  const [, second] = board;

  it('tells boards apart when only a later row has a tile more', () => {
    expect(sameTiles(board, addCourse(board, 'ZZ104', SECOND, NEW_KEY))).toBe(false);
  });

  it('tells boards apart when only the last tile of a row was swapped', () => {
    const swapped = addCourse(removeTile(board, second!.tiles[1]!.key), 'ZZ104', SECOND, NEW_KEY);
    expect(sameTiles(board, swapped)).toBe(false);
  });
});

describe('how a row takes a drop', () => {
  const board = boardOf([term(FIRST, course('ZZ101'))], [FIRST, SECOND], keys());
  const dropped = boardWith(board, { code: 'ZZ102' }, SECOND);
  const verdict = (issues: PlanIssue[], before: AttachedIssues | null) => dropVerdict(attachIssues(dropped, report({ issues })), PREVIEW_KEY, SECOND, before);

  it('lists nothing from elsewhere when the board had no report before the drop', () => {
    const elsewhere = issue({ code: 'not_offered', kind: 'violation', term: FIRST, position: 0, courseCode: 'ZZ101' });
    expect(verdict([elsewhere], null).issues).toEqual([]);
  });

  it('leaves out a new flag in another term and a new violation of the whole plan', () => {
    const before = attachIssues(board, report());
    const flagElsewhere = issue({ code: 'load_below_minimum', kind: 'flag', term: FIRST, credits: 4, limit: 10 });
    const wholePlan = issue({ code: 'requirement_not_covered', kind: 'violation' });
    expect(verdict([flagElsewhere, wholePlan], before).issues).toEqual([]);
  });
});

describe('telling one issue from another', () => {
  it('keeps apart two issues that differ only in their requirement group', () => {
    const inCore = issue({ code: 'not_offered', kind: 'violation', term: FIRST, courseCode: 'ZZ101', requirementGroupId: 'g-core' });
    expect(issueId(inCore)).not.toBe(issueId({ ...inCore, requirementGroupId: 'g-elec' }));
  });
});
