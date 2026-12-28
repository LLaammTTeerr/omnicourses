import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from '../calendar/api.js';
import { degreeAudit } from '../audit/testing/fixtures.js';
import { calendarEnd, Dashboard, DONUT, scaleOf, sector, segments, sparkPoints, type RowState } from './dashboard.js';

const HALF_GAP = DONUT.gapDegrees / 2;
const QUARTER = 90;
const HALF = 180;

const state = (key: string, required: number, d: number, c: number, left: number | null): RowState => ({
  row: { key, hash: `#group-${key}`, name: key, nameEn: null, colour: 'core', required, kind: 'group', compulsory: true, block: key, groupIds: [key], codes: [] },
  d,
  c,
  left,
  cur: [],
  fail: [],
  todo: [],
  unplaced: null,
  options: null,
  missing: [],
  done: [],
});

describe('the donut', () => {
  it('draws a sector clockwise from the top, between the outer and inner rings', () => {
    expect(sector(0, QUARTER)).toBe('M100 -4A104 104 0 0 1 204 100L184 100A84 84 0 0 0 100 16Z');
  });

  it('takes the long way round only for a sector of more than half a turn, wherever it starts', () => {
    const flags = (path: string) => [...path.matchAll(/A(\d+) \1 0 (\d) (\d)/g)].map((arc) => `${arc[2]}${arc[3]}`);
    expect([flags(sector(QUARTER, QUARTER + HALF)), flags(sector(QUARTER, QUARTER + HALF + 1))]).toEqual([['01', '00'], ['11', '10']]);
  });

  it('shares the turn by credits: passed arcs capped at the minimum, then in progress, then remaining, with a gap between arcs', () => {
    const drawn = segments([state('a', 4, 6, 1, null), state('b', 8, 0, 1, 2)], 8);
    expect(drawn.map((s) => [s.state?.row.key, s.kind, s.hit, s.path])).toEqual([
      ['a', 'd', sector(0, 180), sector(HALF_GAP, 180 - HALF_GAP)],
      ['a', 'c', sector(180, 225), sector(180 + HALF_GAP, 225 - HALF_GAP)],
      ['b', 'c', sector(225, 270), sector(225 + HALF_GAP, 270 - HALF_GAP)],
      ['b', 'left', sector(270, 360), sector(270 + HALF_GAP, 360 - HALF_GAP)],
    ]);
  });
});

describe('the ring on the true total', () => {
  it('leaves the credits no group asks for as a neutral arc, so the passed arcs keep their share of the total', () => {
    const drawn = segments([state('a', 4, 4, 0, 0)], 16);
    expect(drawn.map((s) => [s.state?.row.key ?? null, s.kind, s.hit])).toEqual([
      ['a', 'd', sector(0, 90)],
      [null, 'left', sector(90, 360)],
    ]);
  });

  it('counts a combined minimum once: its groups draw what is passed, and it adds only what they do not already lack', () => {
    const b = state('b', 8, 0, 0, 8);
    const c = { ...state('c', 0, 3, 0, null), row: { ...state('c', 0, 3, 0, null).row, required: null } };
    const together = { ...state('bc', 43, 3, 0, 40), row: { ...state('bc', 43, 3, 0, 40).row, colour: 'none' as const, kind: 'together' as const, groupIds: ['b', 'c'] } };
    expect(segments([b, c, together], 43).map((s) => [s.state?.row.key, s.kind, s.hit])).toEqual([
      ['c', 'd', sector(0, (3 / 43) * 360)],
      ['b', 'left', sector((3 / 43) * 360, (3 / 43) * 360 + (8 / 43) * 360)],
      ['bc', 'left', sector((3 / 43) * 360 + (8 / 43) * 360, 360)],
    ]);
  });

  it('gives no group more of a combined minimum than the other groups leave in it, so the arcs still add up to the total', () => {
    const b = state('b', 8, 0, 0, 8);
    const c = { ...state('c', 0, 40, 4, null), row: { ...state('c', 0, 40, 4, null).row, required: null } };
    const together = { ...state('bc', 43, 40, 4, 0), row: { ...state('bc', 43, 40, 4, 0).row, colour: 'none' as const, kind: 'together' as const, groupIds: ['b', 'c'] } };
    expect(segments([b, c, together], 43).map((s) => [s.state?.row.key, s.kind, s.hit])).toEqual([
      ['c', 'd', sector(0, (35 / 43) * 360)],
      ['b', 'left', sector((35 / 43) * 360, 360)],
    ]);
  });
});

describe('the donut of APCS 2024, where the maths and computer science minimum shares maths B with its own row', () => {
  const TOTAL = 163;
  const PASSED_MATHS_B = 8;
  const own = [['general', 40], ['core', 16], ['major', 26], ['graduation', 10], ['maths-b', 8], ['elective', 16], ['physics', 12]] as const;
  const shared = (d: number, c: number) => {
    const row = state('b-and-c', 43, d, c, 43 - d - c);
    return { ...row, row: { ...row.row, groupIds: ['maths-b', 'computer-science-c'] } };
  };
  const ring = (mathsB: number, sharedDone: number) =>
    segments([...own.map(([key, required]) => state(key, required, key === 'maths-b' ? mathsB : 0, 0, required - (key === 'maths-b' ? mathsB : 0))), shared(sharedDone, 0)], TOTAL);
  const rounded = (path: string) => path.replace(/-?\d+\.\d+/g, (n) => Number(n).toFixed(6));
  const arcsOf = (rows: ReturnType<typeof ring>, key: string) => rows.filter((s) => s.state?.row.key === key).map((s) => [s.kind, rounded(s.hit)]);
  const at = (from: number, to: number) => rounded(sector((from / TOTAL) * 360, (to / TOTAL) * 360));

  it('draws each credit once, so the passed arc is its share of the total', () => {
    const drawn = ring(PASSED_MATHS_B, PASSED_MATHS_B);
    expect(arcsOf(drawn, 'maths-b')).toEqual([['d', at(0, PASSED_MATHS_B)]]);
    expect(arcsOf(drawn, 'b-and-c')).toEqual([['left', at(TOTAL - 35, TOTAL)]]);
  });

  it('gives the shared minimum what its group rows do not show, passed credits of the other group included', () => {
    expect(arcsOf(ring(0, 40), 'b-and-c')).toEqual([['d', at(0, 35)]]);
  });
});

describe('the GPA line', () => {
  it('widens the scale by the margin on both sides', () => {
    expect(scaleOf([7, 8.5, 9], 0.5)).toEqual([6.5, 9.5]);
  });

  it('spreads the points across the width, lowest at the bottom, and centres a single point', () => {
    expect(sparkPoints([6, 8, 10], 6, 10)).toEqual([
      { x: 0, y: 29 },
      { x: 52, y: 17 },
      { x: 104, y: 5 },
    ]);
    expect(sparkPoints([7], 6, 8)).toEqual([{ x: 52, y: 17 }]);
  });
});

describe('the GPA change', () => {
  it('shows none for the first term with grades, after a term without any', () => {
    const base = degreeAudit();
    const noGrades = { ...base.terms[0]!, average: null, cumulativeAccumulatedAverage: null };
    const firstGraded = { ...base.terms[0]!, term: { year: 2024, number: 2 as const }, cumulativeAccumulatedAverageChange: null };
    const d = new Dashboard({ audit: { ...base, terms: [noGrades, firstGraded] }, plan: null, today: { year: 2025, number: 1 } });
    expect(d.gpaChange(d.nowIndex - 1)).toBeNull();
  });
});

describe('the end month of the target term', () => {
  it('reads only the end of that very term, not another event or another year', () => {
    const events = [
      { kind: 'registration', academicYear: 2027, term: 1, endsOn: '2027-11-20' },
      { kind: 'term_end', academicYear: 2026, term: 1, endsOn: '2027-01-20' },
      { kind: 'term_end', academicYear: 2027, term: 1, endsOn: '2028-01-20' },
    ] as CalendarEvent[];
    expect(calendarEnd(events, { year: 2027, number: 1 })).toBe('01/2028');
  });
});
