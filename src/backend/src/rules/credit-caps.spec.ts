import { describe, expect, it } from 'vitest';
import { TRANSCRIPT_RESULTS, type TranscriptResult } from '../transcript/transcript-entry.js';
import type { TrainingType } from '../curriculum/curriculum-rules.js';
import { checkTermLoad, countsInTermLoad, creditCaps, everyRowExempt, mainTermMaximum, termKind, termLoadRange } from './credit-caps.js';
import { term } from './testing/fixtures.js';

const CAP_CITATION = 'QĐ 1175/QĐ-KHTN Điều 7.2';
const PETITION_NOTE = 'Allowed by a petition that the faculty supports and the Rector approves (QĐ 1175/QĐ-KHTN Điều 7.2.b).';
const BELOW_MINIMUM_WARNING = 'Registering below the minimum needs written approval from the school, through a petition that the faculty supports and the Rector approves (QĐ 1175/QĐ-KHTN Điều 7.2.b).';

const load = (...credits: number[]) => credits.map((c) => ({ credits: c }));
const BEFORE_LETTER_1856 = term(2025, 1);
const cohort2024 = <T extends TrainingType | null>(trainingType: T) => ({ trainingType, cohortYear: 2024 });

describe('term kind (Điều 6.4, ADR 0012)', () => {
  it('makes every APCS term a main term, term 3 included', () => {
    expect([1, 2, 3].map((n) => termKind('advanced', n as 1 | 2 | 3))).toEqual(['main', 'main', 'main']);
  });

  it('makes term 3 a summer term only in a đại trà program', () => {
    expect(termKind('standard', 1)).toBe('main');
    expect(termKind('standard', 2)).toBe('main');
    expect(termKind('standard', 3)).toBe('summer');
    expect(termKind('high_quality', 3)).toBe('main');
    expect(termKind('joint', 3)).toBe('main');
  });

  it('says nothing when the training type is not recorded', () => {
    expect(termKind(null, 3)).toBeNull();
  });
});

describe('credit caps (Điều 7.2)', () => {
  it('gives Tiên tiến, Liên kết and Chất lượng cao 10–22 in every term before 2026–2027', () => {
    for (const type of ['advanced', 'joint', 'high_quality'] as const) expect(creditCaps(cohort2024(type), BEFORE_LETTER_1856)).toEqual({ min: 10, max: 22 });
  });

  it('gives đại trà 14–25 in a main term and at most 12, with no minimum, in summer', () => {
    expect(creditCaps(cohort2024('standard'), BEFORE_LETTER_1856)).toEqual({ min: 14, max: 25 });
    expect(creditCaps(cohort2024('standard'), term(2025, 3))).toEqual({ min: null, max: 12 });
  });

  it.each([1, 2, 3] as const)('APCS term %s: 10 and 22 are allowed, 9 and 23 are violations', (number) => {
    expect(checkTermLoad(cohort2024('advanced'), term(2025, number), load(4, 4, 2)).violations).toEqual([]);
    expect(checkTermLoad(cohort2024('advanced'), term(2025, number), load(4, 4, 4, 4, 4, 2)).violations).toEqual([]);
    expect(checkTermLoad(cohort2024('advanced'), term(2025, number), load(4, 4, 1)).violations).toEqual([
      { rule: 'below_minimum', credits: 9, limit: 10, citation: CAP_CITATION, petition: BELOW_MINIMUM_WARNING },
    ]);
    expect(checkTermLoad(cohort2024('advanced'), term(2025, number), load(4, 4, 4, 4, 4, 3)).violations).toEqual([
      { rule: 'above_maximum', credits: 23, limit: 22, citation: CAP_CITATION, petition: PETITION_NOTE },
    ]);
  });

  it('warns that a load below the minimum needs written approval from the school, in every main term in scope, with no final-term exemption (Thắng, #496)', () => {
    const lateMainTerm = checkTermLoad({ trainingType: 'advanced', cohortYear: 2025 }, term(2028, 3), load(4)).violations;
    expect(lateMainTerm.map((v) => [v.rule, v.petition])).toEqual([['below_minimum', BELOW_MINIMUM_WARNING]]);
  });

  it('cites Điều 7.2 and the petition route', () => {
    const [violation] = checkTermLoad(cohort2024('advanced'), term(2025, 1), load(30)).violations;
    expect(violation!.citation).toBe('QĐ 1175/QĐ-KHTN Điều 7.2');
    expect(violation!.petition).toMatch(/faculty.*Rector/);
  });

  it('đại trà term 3 (summer): 12 allowed, 13 a violation, a light load no violation', () => {
    expect(checkTermLoad(cohort2024('standard'), term(2025, 3), load(4, 4, 4))).toEqual({ kind: 'summer', credits: 12, caps: { min: null, max: 12 }, violations: [] });
    expect(checkTermLoad(cohort2024('standard'), term(2025, 3), load(4, 4, 4, 1)).violations.map((v) => [v.rule, v.credits, v.limit])).toEqual([['above_maximum', 13, 12]]);
    expect(checkTermLoad(cohort2024('standard'), term(2025, 3), load(2)).violations).toEqual([]);
  });

  it('đại trà main term: 14 and 25 allowed, 13 and 26 violations', () => {
    expect(checkTermLoad(cohort2024('standard'), term(2025, 1), load(4, 4, 4, 2)).violations).toEqual([]);
    expect(checkTermLoad(cohort2024('standard'), term(2025, 1), load(5, 5, 5, 5, 5)).violations).toEqual([]);
    expect(checkTermLoad(cohort2024('standard'), term(2025, 1), load(4, 4, 4, 1)).violations.map((v) => v.rule)).toEqual(['below_minimum']);
    expect(checkTermLoad(cohort2024('standard'), term(2025, 2), load(5, 5, 5, 5, 5, 1)).violations.map((v) => v.rule)).toEqual(['above_maximum']);
  });

  it('leaves GDQP, GDTC and general foreign language out of the đại trà minimum only', () => {
    const courses = [{ credits: 4 }, { credits: 4 }, { credits: 4 }, { credits: 4, excludedFromMinimum: true }];
    expect(checkTermLoad(cohort2024('standard'), term(2025, 1), courses).violations).toEqual([
      { rule: 'below_minimum', credits: 12, limit: 14, citation: CAP_CITATION, petition: BELOW_MINIMUM_WARNING },
    ]);
    expect(checkTermLoad(cohort2024('advanced'), term(2025, 1), courses).violations).toEqual([]);
  });

  it('counts retakes in the load (Điều 7.1.b): the load is every course given', () => {
    expect(checkTermLoad(cohort2024('advanced'), term(2025, 1), load(4, 4, 4, 4, 4, 4)).credits).toBe(24);
  });

  it('gives the maximum of a main term: 25 for đại trà, 22 for every other training type', () => {
    expect(mainTermMaximum('standard')).toBe(25);
    for (const type of ['advanced', 'joint', 'high_quality'] as const) expect(mainTermMaximum(type)).toBe(22);
  });

  it('checks no cap when the training type is not recorded', () => {
    expect(checkTermLoad(cohort2024(null), term(2025, 1), load(30))).toEqual({ kind: null, credits: 30, caps: null, violations: [] });
  });
});

describe('the term minimum of letter 1856/KHTN-ĐT for cohorts 2025 and earlier (QĐ 3087/QĐ-KHTN Điều 7.6.a, #474)', () => {
  const LETTER_1856_CITATION = 'CV 1856/KHTN-ĐT, QĐ 3087/QĐ-KHTN Điều 7.6.a';
  const FIRST_TERM = term(2026, 1);
  const rules = (trainingType: TrainingType, cohortYear: number) => ({ trainingType, cohortYear });

  it('lowers the minimum to 9 for Tiên tiến and 8 for Chất lượng cao from term 1 of 2026–2027, the maximum staying 22', () => {
    expect(creditCaps(rules('advanced', 2025), FIRST_TERM)).toEqual({ min: 9, max: 22 });
    expect(creditCaps(rules('high_quality', 2022), term(2027, 3))).toEqual({ min: 8, max: 22 });
  });

  it('APCS in a main term of 2026–2027: 9 credits are allowed, 8 a violation citing the letter', () => {
    expect(checkTermLoad(rules('advanced', 2024), FIRST_TERM, load(4, 4, 1)).violations).toEqual([]);
    expect(checkTermLoad(rules('advanced', 2024), term(2026, 3), load(4, 4)).violations).toEqual([
      { rule: 'below_minimum', credits: 8, limit: 9, citation: LETTER_1856_CITATION, petition: BELOW_MINIMUM_WARNING },
    ]);
  });

  it('CLC in a main term of 2026–2027: 8 credits are allowed, 7 a violation', () => {
    expect(checkTermLoad(rules('high_quality', 2024), FIRST_TERM, load(4, 4)).violations).toEqual([]);
    expect(checkTermLoad(rules('high_quality', 2024), FIRST_TERM, load(4, 3)).violations.map((v) => [v.rule, v.credits, v.limit, v.citation])).toEqual([
      ['below_minimum', 7, 8, LETTER_1856_CITATION],
    ]);
  });

  it('keeps 10 in a term before 2026–2027: 9 credits in 2025–2026 are still a violation', () => {
    expect(checkTermLoad(rules('advanced', 2024), term(2025, 3), load(4, 4, 1)).violations.map((v) => [v.rule, v.limit, v.citation])).toEqual([
      ['below_minimum', 10, CAP_CITATION],
    ]);
  });

  it('leaves what the letter or a person has not settled at 10: Liên kết, and cohorts after 2025', () => {
    expect(creditCaps(rules('joint', 2024), FIRST_TERM)).toEqual({ min: 10, max: 22 });
    expect(creditCaps(rules('advanced', 2026), FIRST_TERM)).toEqual({ min: 10, max: 22 });
    expect(creditCaps(rules('standard', 2024), FIRST_TERM)).toEqual({ min: 14, max: 25 });
  });

  it('cites Điều 7.2 for the maximum, also in a term the letter lowers the minimum of', () => {
    expect(checkTermLoad(rules('advanced', 2024), FIRST_TERM, load(23)).violations.map((v) => v.citation)).toEqual([CAP_CITATION]);
  });
});

describe('the credit range of one term (#749)', () => {
  it('gives the caps of the term with the source of each limit', () => {
    expect(termLoadRange({ trainingType: 'standard', cohortYear: 2024 }, term(2025, 3))).toEqual({
      term: term(2025, 3),
      min: null,
      max: 12,
      minimumCitation: 'QĐ 1175/QĐ-KHTN Điều 7.2',
      maximumCitation: 'QĐ 1175/QĐ-KHTN Điều 7.2',
    });
    expect(termLoadRange({ trainingType: 'high_quality', cohortYear: 2024 }, term(2026, 1))).toMatchObject({ min: 8, max: 22, minimumCitation: 'CV 1856/KHTN-ĐT, QĐ 3087/QĐ-KHTN Điều 7.6.a' });
  });

  it('gives none when the training type is not recorded', () => {
    expect(termLoadRange({ trainingType: null, cohortYear: 2024 }, term(2026, 1))).toBeNull();
  });
});

describe('what counts in a transcript term load (Điều 7.1.b; decision R2, #240 and #309)', () => {
  it('counts every result but exempt', () => {
    const counted = TRANSCRIPT_RESULTS.map((result) => [result, countsInTermLoad({ courseCode: 'ZZA1', courseName: 'Course ZZA1', credits: 4, result, grade: null, term: term(2024, 1) })]);
    expect(Object.fromEntries(counted)).toEqual({ graded: true, in_progress: true, exempt: false, pass: true, fail: true });
  });

  it('leaves a course out only when every row of it in the term is exempt (answer R2.4)', () => {
    const row = (result: TranscriptResult) => ({ courseCode: 'ZZA1', courseName: 'Course ZZA1', credits: 4, result, grade: null, term: term(2024, 1) });
    expect(everyRowExempt([row('exempt'), row('exempt')])).toBe(true);
    expect(TRANSCRIPT_RESULTS.filter((result) => result !== 'exempt').map((result) => everyRowExempt([row('exempt'), row(result)]))).toEqual([false, false, false, false]);
  });
});
