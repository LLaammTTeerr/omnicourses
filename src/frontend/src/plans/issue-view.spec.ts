import { describe, expect, it } from 'vitest';
import type { Term } from '../terms.js';
import { capOf, groupUnknowns, meter } from './issue-view.js';
import { issue } from './testing/fixtures.js';

const TERM: Term = { year: 2026, number: 1 };

describe('meter', () => {
  it('splits a load into what the term holds and what a drop would add', () => {
    const load = { term: TERM, kind: 'main', credits: 25, caps: { min: 10, max: 22 } } as const;
    expect(meter(load, 25)).toEqual({ kept: 25, added: 0, credits: 25, min: 10, max: 22 });
    expect(meter(load, 21)).toEqual({ kept: 21, added: 4, credits: 25, min: 10, max: 22 });
    expect(meter(load, 28)).toEqual({ kept: 25, added: 0, credits: 25, min: 10, max: 22 });
  });

  it('draws nothing for a term with no caps on record', () => {
    expect(meter({ term: TERM, kind: null, credits: 8, caps: null }, 8)).toBeNull();
  });
});

describe('groupUnknowns', () => {
  it('says what is unknown once, with the courses of each term under it', () => {
    const next: Term = { year: 2026, number: 2 };
    const unknown = (term: Term | null, courseCode: string | null) => issue({ code: 'prerequisites_not_recorded', kind: 'unknown', term, courseCode });
    const caps = issue({ code: 'caps_not_checked', kind: 'unknown', term: null, courseCode: null });
    expect(groupUnknowns([unknown(TERM, 'ZZ101'), caps, unknown(next, 'ZZ201'), unknown({ ...TERM }, 'ZZ102')])).toEqual([
      { code: 'prerequisites_not_recorded', places: [{ term: TERM, courses: ['ZZ101', 'ZZ102'] }, { term: next, courses: ['ZZ201'] }] },
      { code: 'caps_not_checked', places: [{ term: null, courses: [] }] },
    ]);
  });
});

describe('capOf', () => {
  it('reads over and under from the engine, and never judges a load itself', () => {
    expect(capOf([issue({ code: 'load_above_maximum', kind: 'violation', term: TERM })], 30)).toBe('over');
    expect(capOf([issue({ code: 'load_below_minimum', kind: 'flag', term: TERM })], 2)).toBe('under');
    expect(capOf([], 40)).toBe('ok');
    expect(capOf([], 0)).toBe('');
  });
});
