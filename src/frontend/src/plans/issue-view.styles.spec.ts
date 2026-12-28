import { describe, expect, it } from 'vitest';
import type { Term } from '../terms.js';
import { BAR_CODES, capOf, clause, groupByCode, KIND_STYLE, meter } from './issue-view.js';

const TERM: Term = { year: 2026, number: 3 };
const SUMMER_CAPS = { min: null, max: 8 };
const LOAD_CODES = ['load_above_maximum', 'load_below_minimum'] as const;
const CREDITS = 12;

describe('how an issue looks', () => {
  it('marks a violation with the alert icon in the bad tone, a flag and an unknown with the info icon', () => {
    expect(KIND_STYLE).toEqual({ violation: { icon: 'alert', tone: 'bad' }, flag: { icon: 'info', tone: 'warn' }, unknown: { icon: 'info', tone: 'line' } });
  });

  it('names the article of a citation, and nothing when it cites none', () => {
    expect([clause('QĐ 1175/QĐ-KHTN Điều 17.3.b'), clause('QĐ 1175/QĐ-KHTN')]).toEqual(['Điều 17.3.b', null]);
  });

  it('puts issues of one code in one block, violations first, with each source once', () => {
    const low = { issue: { code: 'load_below_minimum', kind: 'flag', citation: 'A' } } as const;
    const unmet = { issue: { code: 'prerequisite_not_met', kind: 'violation', citation: 'B' } } as const;
    expect(groupByCode([low, unmet, low]).map(({ code, rows, citations }) => [code, rows.length, citations])).toEqual([
      ['prerequisite_not_met', 1, ['B']],
      ['load_below_minimum', 2, ['A']],
    ]);
  });

  it('leaves both load issues to the load bar', () => {
    expect(LOAD_CODES.map((code) => BAR_CODES.has(code))).toEqual([true, true]);
  });
});

describe('the load of a term', () => {
  it('is under the minimum only when that issue is reported, not for any other issue', () => {
    expect([capOf([{ code: 'prerequisite_not_met' }], CREDITS), capOf([{ code: 'load_below_minimum' }], CREDITS)]).toEqual(['ok', 'under']);
  });

  it('draws no minimum mark for a term that has no minimum', () => {
    expect(meter({ term: TERM, kind: 'summer', credits: CREDITS, caps: SUMMER_CAPS }, CREDITS)!.min).toBeNull();
  });
});
