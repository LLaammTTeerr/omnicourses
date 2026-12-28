import { describe, expect, it } from 'vitest';
import type { Lang } from '../locale.js';
import { ICONS } from '../shell/icons.js';
import { COURSE_STATE_KINDS, shownState, stateOfPlacement, type CourseState } from './course-state.js';

const LANGS: readonly Lang[] = ['vi', 'en'];

describe('what a tile says about its state', () => {
  it.each(COURSE_STATE_KINDS)('says %s in words in both languages, with an icon unless nothing has happened yet', (kind) => {
    for (const lang of LANGS) {
      const { text, icon } = shownState({ kind }, lang);
      expect(text).not.toBe('');
      if (kind === 'notTaken') expect(icon).toBeNull();
      else expect(ICONS).toHaveProperty(icon!);
    }
  });

  it.each<[CourseState, string, string, string | null]>([
    [{ kind: 'failed', grade: 3.5 }, 'Chưa đạt', 'Failed', '3,5'],
    [{ kind: 'locked', courseCode: 'CS469' }, 'Cần CS469', 'Needs CS469', null],
    [{ kind: 'notOffered', termNumbers: [2] }, 'Mở HK2', 'Term 2 only', null],
    [{ kind: 'tooEarly', term: { year: 2026, number: 3 } }, 'Từ HK3 26–27', 'From T3 26–27', null],
    [{ kind: 'creditsShort', credits: 140 }, 'Cần 140 tín chỉ', 'Needs 140 credits', null],
    [{ kind: 'needs', courseCode: 'CS469', others: 1 }, 'CS469 +1', 'CS469 +1', null],
  ])('%o reads "%s" and "%s"', (state, vi, en, grade) => {
    expect(shownState(state, 'vi')).toMatchObject({ text: vi, grade });
    expect(shownState(state, 'en').text).toBe(en);
  });
});

describe('the state of a placed course', () => {
  const missing = { code: 'prerequisite_not_met', missingCourseCodes: ['CS469'] };
  const passed = { code: 'already_passed' };

  it('is planned, a retake after a fail, or an open slot when nothing is wrong', () => {
    expect(stateOfPlacement([])).toEqual({ kind: 'planned' });
    expect(stateOfPlacement([], { failedBefore: true, grade: 3.5 })).toEqual({ kind: 'retake', grade: 3.5 });
    expect(stateOfPlacement([], { vacant: true })).toEqual({ kind: 'slot' });
  });

  it('is its most serious issue, with the number of the others', () => {
    expect(stateOfPlacement([passed, missing])).toMatchObject({ kind: 'needs', courseCode: 'CS469', others: 1 });
    expect(stateOfPlacement([passed], { grade: 6.6 })).toMatchObject({ kind: 'alreadyPassed', grade: 6.6 });
  });

  it('says nothing about what is only not recorded', () => {
    expect(stateOfPlacement([{ code: 'prerequisites_not_recorded' }, { code: 'offering_terms_not_recorded' }])).toEqual({ kind: 'planned' });
  });
});
