import { nextTick, ref } from 'vue';
import { describe, expect, it } from 'vitest';
import { REGISTRATION } from '../calendar/testing/fixtures.js';
import type { RegistrationRule } from '../curriculum/api.js';
import type { CohortDetails } from './api.js';
import {
  calendarEventChanges,
  calendarEventValues,
  cohortMatches,
  cohortValues,
  courseChanges,
  courseValues,
  enteredNumber,
  useDirty,
  useValuesOnOpen,
  newCalendarEventBody,
  programValues,
  sameRule,
} from './forms.js';
import { catalogCourse } from './testing/fixtures.js';

const saved = calendarEventValues(REGISTRATION);
const PROGRAM = { code: 'ZZPROG', nameVi: 'Chương trình thử', nameEn: null, faculty: 'Khoa thử' };
const COHORT: CohortDetails = {
  id: '00000000-0000-4000-8000-0000000000c9',
  programId: '00000000-0000-4000-8000-0000000000a1',
  cohortYear: 2026,
  code: 'ZZPROG2026',
  nameVi: 'Khóa thử 2026',
  nameEn: null,
  language: 'vi',
  totalCreditsMin: null,
  offered: false,
  updatedAt: '2026-11-25T02:00:00.000Z',
};
const ONLY_EARLIEST: RegistrationRule = { earliest: { yearOfStudy: 4, number: 2 }, creditMinimum: null, isInternship: false, directlyAfter: null };
const ONLY_MINIMUM: RegistrationRule = { earliest: null, creditMinimum: { credits: 140, from: { year: 2026, number: 1 } }, isInternship: false, directlyAfter: null };

describe('the calendar fields an edit sends (F10)', () => {
  it('sends each changed field as the API stores it, and a date typed with spaces around it as unchanged', () => {
    const typed = {
      ...saved,
      academicYear: ' 2027 ',
      kind: 'exam_period' as const,
      startsOn: ' 2026-11-12 ',
      endsOn: ` ${REGISTRATION.endsOn} `,
      titleEn: ' Registration ',
      sourceUrl: ' https://example.edu.vn/moi ',
    };
    expect(calendarEventChanges(REGISTRATION, typed)).toEqual({ academicYear: 2027, kind: 'exam_period', startsOn: '2026-11-12', titleEn: 'Registration', sourceUrl: 'https://example.edu.vn/moi' });
  });

  it('sends a cleared kind, English title and source link as null', () => {
    expect(calendarEventChanges(REGISTRATION, { ...saved, kind: '', titleEn: ' ', sourceUrl: '' })).toEqual({ kind: null, titleEn: null, sourceUrl: null });
  });

  it('sends the dates of a new event without the spaces typed around them', () => {
    const typed = { ...saved, startsOn: ` ${REGISTRATION.startsOn} `, endsOn: ` ${REGISTRATION.endsOn} ` };
    expect(newCalendarEventBody(typed)).toMatchObject({ startsOn: REGISTRATION.startsOn, endsOn: REGISTRATION.endsOn });
  });
});

describe('the days of a one-day calendar date (F10)', () => {
  const oneDay = { ...REGISTRATION, endsOn: REGISTRATION.startsOn };

  it('leaves the last day empty in the edit form, and keeps both days of a longer date', () => {
    expect(calendarEventValues(oneDay).endsOn).toBe('');
    expect(calendarEventValues(REGISTRATION).endsOn).toBe(REGISTRATION.endsOn);
  });

  it.each(['2026-11-08', '2026-11-12'])('moves it whole when only the first day changes to %s', (moved) => {
    expect(calendarEventChanges(oneDay, { ...calendarEventValues(oneDay), startsOn: moved })).toEqual({ startsOn: moved, endsOn: moved });
  });

  it('sends nothing for a form that was opened and saved untouched', () => {
    expect(calendarEventChanges(oneDay, calendarEventValues(oneDay))).toEqual({});
  });
});

describe('the course form', () => {
  it('opens a course with no periods on record with every period box empty', () => {
    const none = catalogCourse('ZZ200', { theoryPeriods: null, labPeriods: null, exercisePeriods: null, projectPeriods: null });
    expect(courseValues(none)).toMatchObject({ theoryPeriods: '', labPeriods: '', exercisePeriods: '', projectPeriods: '' });
  });

  it('compares course names as text, even names made of digits', () => {
    const digits = catalogCourse('ZZ200', { nameVi: '2024', nameEn: '2025' });
    expect(courseChanges(digits, courseValues(digits))).toEqual({});
  });

  it('reads a number with two decimals as a number', () => {
    expect(enteredNumber(' 2.55 ')).toBe(2.55);
  });
});

describe('the program and cohort forms (UC-11 A1, A2)', () => {
  it('opens a new program with every box empty, and a saved one with its code', () => {
    expect([programValues(null), programValues(PROGRAM).code]).toEqual([{ code: '', nameVi: '', nameEn: '', faculty: '' }, PROGRAM.code]);
  });

  it('opens a new cohort with every box empty, and a saved one with its code', () => {
    expect([cohortValues(null), cohortValues(COHORT).code]).toEqual([{ cohortYear: '', code: '', nameVi: '', nameEn: '', language: '', offered: false }, COHORT.code]);
  });

  it('finds the cohort created from a year typed with spaces, but not a cohort of that year with another code', () => {
    const typed = cohortValues(COHORT);
    expect([cohortMatches(COHORT, { ...typed, cohortYear: ` ${COHORT.cohortYear} ` }, true), cohortMatches(COHORT, { ...typed, code: 'ZZPROG2026B' }, true)]).toEqual([true, false]);
  });
});

describe('recognising a saved registration rule after a lost answer', () => {
  it('compares a rule with no earliest term, or no credit minimum, with the rule sent', () => {
    expect([sameRule(ONLY_EARLIEST, { ...ONLY_EARLIEST }), sameRule(ONLY_MINIMUM, { ...ONLY_MINIMUM }), sameRule(ONLY_EARLIEST, ONLY_MINIMUM)]).toEqual([true, true, false]);
  });
});

describe('useDirty: whether a dialog holds something not saved', () => {
  it('is dirty once a value differs from what the dialog opened with, and clean again when it is put back', async () => {
    const open = ref(false);
    const saved = ref('ZZ101');
    const values = useValuesOnOpen(() => open.value, () => ({ code: saved.value }));
    const dirty = useDirty(() => open.value, values);
    saved.value = 'ZZ102';
    open.value = true;
    await nextTick();
    expect(dirty.value).toBe(false);
    values.code = 'ZZ103';
    expect(dirty.value).toBe(true);
    values.code = 'ZZ102';
    expect(dirty.value).toBe(false);
  });
});
