import type { Type } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { flattenErrors, validateStrict } from '../common/api-requests.js';
import { CreateCourseDto, UpdateCourseDto } from './catalog-admin.dto.js';

const messages = async (dto: Type<object>, body: object) => flattenErrors((await validateStrict<object>(dto, body)).errors ?? []);
const INT4_MAX = 2_147_483_647;
const course = { code: 'ZZ101', nameVi: 'Học phần thử', credits: 3 };

describe('credit and period counts', () => {
  it('answers a value that is not a whole number with the messages it had before the bound existed', async () => {
    for (const credits of ['abc', '3', null, undefined, {}]) {
      expect(await messages(CreateCourseDto, { ...course, credits })).toEqual(['credits must not be less than 1', 'credits must be an integer number']);
    }
    expect(await messages(CreateCourseDto, { ...course, credits: 2.5 })).toEqual(['credits must be an integer number']);
    expect(await messages(CreateCourseDto, { ...course, credits: Infinity })).toEqual(['credits must be an integer number']);
    expect(await messages(CreateCourseDto, { ...course, theoryPeriods: 'x' })).toEqual(['theoryPeriods must not be less than 0', 'theoryPeriods must be an integer number']);
    expect(await messages(UpdateCourseDto, { credits: 'abc', labPeriods: '4' })).toEqual([
      'credits must not be less than 1',
      'credits must be an integer number',
      'labPeriods must not be less than 0',
      'labPeriods must be an integer number',
    ]);
  });

  it('refuses a whole number above what the database stores, and only that', async () => {
    expect(await messages(CreateCourseDto, { ...course, credits: INT4_MAX + 1, projectPeriods: 1e30 })).toEqual([
      `credits must not be greater than ${INT4_MAX}`,
      `projectPeriods must not be greater than ${INT4_MAX}`,
    ]);
    expect(await messages(UpdateCourseDto, { exercisePeriods: INT4_MAX + 1 })).toEqual([`exercisePeriods must not be greater than ${INT4_MAX}`]);
    expect(await messages(CreateCourseDto, { ...course, credits: INT4_MAX, theoryPeriods: INT4_MAX })).toEqual([]);
    expect(await messages(CreateCourseDto, { ...course, credits: 0, labPeriods: -1 })).toEqual(['credits must not be less than 1', 'labPeriods must not be less than 0']);
  });
});
