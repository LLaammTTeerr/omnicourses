import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { fieldErrorsOf } from '../common/api-requests.js';
import { COMPONENT_NAME_MAX_LENGTH, MAX_COMPONENTS } from './component-score.js';
import { CourseAttemptParamsDto, SaveComponentScoresDto } from './transcript-components.dto.js';

const component = (overrides: Record<string, unknown> = {}) => ({ name: 'Midterm', weight: 100, score: 8.25, ...overrides });
const evenly = (count: number) => Array.from({ length: count }, (_, i) => component({ name: `Part ${i}`, weight: i === 0 ? 100 - (count - 1) : 1 }));

async function errorsFor(components: unknown): Promise<string[]> {
  return fieldErrorsOf(await validate(plainToInstance(SaveComponentScoresDto, { components }))).map(({ field, rule }) => `${field}:${rule}`);
}

async function paramErrors(params: Record<string, unknown>): Promise<string[]> {
  return fieldErrorsOf(await validate(plainToInstance(CourseAttemptParamsDto, params))).map(({ field, rule }) => `${field}:${rule}`);
}

describe('SaveComponentScoresDto validation', () => {
  it.each([
    ['an empty list', []],
    ['weights that add up to 100', [component({ weight: 30 }), component({ name: 'Final', weight: 70, score: null })]],
    ['scores of 0 and 10', [component({ weight: 50, score: 0 }), component({ name: 'Lab', weight: 50, score: 10 })]],
    ['the longest name', [component({ name: 'x'.repeat(COMPONENT_NAME_MAX_LENGTH) })]],
    ['the most components', evenly(MAX_COMPONENTS)],
  ])('accepts %s', async (_label, components) => {
    expect(await errorsFor(components)).toEqual([]);
  });

  it('trims a name', () => {
    expect(plainToInstance(SaveComponentScoresDto, { components: [component({ name: '  Lab ' })] }).components[0]!.name).toBe('Lab');
  });

  it.each([
    ['no list', undefined, 'components:isArray'],
    ['too many components', evenly(MAX_COMPONENTS + 1), 'components:arrayMaxSize'],
    ['names that differ only in case and spaces', [component({ weight: 50 }), component({ name: ' MIDTERM ', weight: 50 })], 'components:arrayUnique'],
    ['weights that add up to 99', [component({ weight: 99 })], 'components:weightsAddUp'],
    ['weights that add up to 101', [component({ weight: 51 }), component({ name: 'Final', weight: 50 })], 'components:weightsAddUp'],
    ['a blank name', [component({ name: '   ' })], 'components.0.name:isNotEmpty'],
    ['a name that is too long', [component({ name: 'x'.repeat(COMPONENT_NAME_MAX_LENGTH + 1) })], 'components.0.name:maxCodePoints'],
    ['a weight of 0', [component(), component({ name: 'Lab', weight: 0 })], 'components.1.weight:min'],
    ['a weight above 100', [component({ weight: 101 })], 'components.0.weight:max'],
    ['a fractional weight', [component({ weight: 99.5 })], 'components.0.weight:isInt'],
    ['a score left out', [component({ score: undefined })], 'components.0.score:isNumber'],
    ['a score with three decimals', [component({ score: 7.125 })], 'components.0.score:isNumber'],
    ['a score written as text', [component({ score: '8' })], 'components.0.score:isNumber'],
    ['a negative score', [component({ score: -0.5 })], 'components.0.score:min'],
    ['a score above 10', [component({ score: 10.01 })], 'components.0.score:max'],
  ])('rejects %s', async (_label, components, error) => {
    expect(await errorsFor(components)).toContain(error);
  });

  it('names the wrong weight only, not also the total, when a weight is no whole number', async () => {
    expect(await errorsFor([component({ weight: '100' })])).not.toContain('components:weightsAddUp');
  });
});

describe('CourseAttemptParamsDto validation', () => {
  it('reads the path as a canonical course code and numbers', async () => {
    const params = { courseCode: 'zz101', termYear: '2025', termNumber: '1' };
    expect(await paramErrors(params)).toEqual([]);
    expect(plainToInstance(CourseAttemptParamsDto, params)).toEqual({ courseCode: 'ZZ101', termYear: 2025, termNumber: 1 });
  });

  it.each([
    ['a code with punctuation', { courseCode: 'ZZ-101' }, 'courseCode:matches'],
    ['a year past smallint', { termYear: '99999' }, 'termYear:max'],
    ['a year that is no number', { termYear: 'x' }, 'termYear:isInt'],
    ['term 4', { termNumber: '4' }, 'termNumber:isIn'],
  ])('rejects %s', async (_label, overrides, error) => {
    expect(await paramErrors({ courseCode: 'ZZ101', termYear: '2025', termNumber: '1', ...overrides })).toContain(error);
  });
});
