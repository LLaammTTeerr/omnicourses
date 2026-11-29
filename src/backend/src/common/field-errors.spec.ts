import { BadRequestException, type HttpException, type Type as Class } from '@nestjs/common';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsString, Max, Min, ValidateNested } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CreateCalendarEventDto, UpdateCalendarEventDto } from '../academic-calendar/academic-calendar.dto.js';
import { CreateCourseDto, UpdateCourseDto } from '../curriculum-admin/catalog-admin.dto.js';
import { CreateRequirementGroupDto, SetOfferingTermsDto, SetPrerequisitesDto, UpdateRequirementGroupDto } from '../curriculum-admin/curriculum-admin.dto.js';
import { ImportConfirmRequestDto, ImportPreviewRequestDto } from '../curriculum-admin/csv-import.dto.js';
import { CreateCohortDto, CreateProgramDto, UpdateCohortDto } from '../curriculum-admin/program-admin.dto.js';
import { strictPipe } from './api-requests.js';
import { MAX_INTEGER } from './column-limits.js';
import { IsCalendarDate, MaxCodePoints, NoControlCharacter, NoNullCharacter, StorableInteger } from './field-validators.js';

const NUL = String.fromCharCode(0);
const BELL = String.fromCharCode(7);

class Item {
  @IsString()
  @MaxCodePoints(5)
  name!: string;
}

class Sample {
  @IsInt()
  @Min(1)
  @Max(9)
  @StorableInteger()
  count!: number;

  @IsIn(['a', 'b'])
  kind!: string;

  @IsArray()
  @ArrayMaxSize(2)
  @IsIn([1, 2, 3], { each: true })
  terms!: number[];

  @IsString()
  @NoNullCharacter
  @NoControlCharacter
  note!: string;

  @IsCalendarDate()
  day!: string;

  @ValidateNested()
  @Type(() => Item)
  item!: Item;

  @ValidateNested({ each: true })
  @Type(() => Item)
  items!: Item[];
}

const VALID = { count: 1, kind: 'a', terms: [1], note: 'ok', day: '2026-09-01', item: { name: 'ok' }, items: [{ name: 'ok' }] };

async function refusal(metatype: Class<object>, body: object): Promise<Record<string, unknown>> {
  try {
    await strictPipe.transform(body, { type: 'body', metatype });
  } catch (error) {
    expect(error).toBeInstanceOf(BadRequestException);
    return (error as HttpException).getResponse() as Record<string, unknown>;
  }
  throw new Error('the body was accepted');
}

const fieldErrors = async (body: object) => (await refusal(Sample, { ...VALID, ...body })).fieldErrors;

describe('the strict body pipe names each field and rule that failed', () => {
  it('keeps statusCode, code and message, and adds fieldErrors after them, one entry per message', async () => {
    const answer = await refusal(Sample, { ...VALID, count: 0, kind: 'c' });
    expect(Object.keys(answer)).toEqual(['statusCode', 'code', 'message', 'fieldErrors']);
    expect(answer).toMatchObject({ statusCode: 400, code: 'validation_failed', message: ['count must not be less than 1', 'kind must be one of the following values: a, b'] });
    expect((answer.fieldErrors as { message: string }[]).map((error) => error.message)).toEqual(answer.message);
  });

  it.each([
    ['min', { count: 0 }, { field: 'count', rule: 'min', each: false, values: { min: 1 }, message: 'count must not be less than 1' }],
    ['max', { count: 10 }, { field: 'count', rule: 'max', each: false, values: { max: 9 }, message: 'count must not be greater than 9' }],
    ['isInt', { count: 1.5 }, { field: 'count', rule: 'isInt', each: false, values: {}, message: 'count must be an integer number' }],
    ['isIn', { kind: 'c' }, { field: 'kind', rule: 'isIn', each: false, values: { allowed: ['a', 'b'] }, message: 'kind must be one of the following values: a, b' }],
    ['isIn on each item', { terms: [4] }, { field: 'terms', rule: 'isIn', each: true, values: { allowed: [1, 2, 3] }, message: 'terms: each value in terms must be one of the following values: 1, 2, 3' }],
    ['arrayMaxSize', { terms: [1, 2, 3] }, { field: 'terms', rule: 'arrayMaxSize', each: false, values: { max: 2 }, message: 'terms must contain no more than 2 elements' }],
    ['isArray', { terms: 1 }, { field: 'terms', rule: 'isArray', each: false, values: {}, message: 'terms must be an array' }],
    ['noNullCharacter', { note: `a${NUL}` }, { field: 'note', rule: 'noNullCharacter', each: false, values: {}, message: 'note must not contain a null character (U+0000)' }],
    ['noControlCharacter', { note: `a${BELL}` }, { field: 'note', rule: 'noControlCharacter', each: false, values: {}, message: 'note must not contain a control character' }],
    ['isCalendarDate', { day: '2026-02-30' }, { field: 'day', rule: 'isCalendarDate', each: false, values: {}, message: 'day must be a date written YYYY-MM-DD' }],
    ['a nested field', { item: { name: 'too long' } }, { field: 'item.name', rule: 'maxCodePoints', each: false, values: { max: 5 }, message: 'item.name must be shorter than or equal to 5 characters' }],
    ['an array item', { items: [{ name: 'ok' }, { name: 7 }] }, { field: 'items.1.name', rule: 'isString', each: false, values: {}, message: 'items.1.name must be a string' }],
    ['a field the body may not have', { extra: true }, { field: 'extra', rule: 'whitelistValidation', each: false, values: {}, message: 'extra: property extra should not exist' }],
  ] as const)('%s', async (_, body, expected) => {
    expect(await fieldErrors(body)).toContainEqual(expected);
  });

  it('gives the largest storable integer as the maximum of storableInteger', async () => {
    expect(await fieldErrors({ count: MAX_INTEGER + 1 })).toContainEqual({
      field: 'count',
      rule: 'storableInteger',
      each: false,
      values: { max: MAX_INTEGER },
      message: `count must not be greater than ${MAX_INTEGER}`,
    });
  });
});

const BASE_MESSAGES: [Class<object>, object, string[]][] = [
  [CreateCourseDto, {}, ['code must be a string', 'nameVi must be shorter than or equal to 255 characters', 'nameVi should not be empty', 'nameVi must not contain a null character (U+0000)', 'nameVi must be a string', 'credits must not be less than 1', 'credits must be an integer number']],
  [CreateCourseDto, { code: 5, nameVi: '', nameEn: 'x'.repeat(256), credits: 0, theoryPeriods: 1.5, labPeriods: -1, exercisePeriods: 2147483648, projectPeriods: '3', extra: 1 }, ['extra: property extra should not exist', 'code must be a string', 'nameVi should not be empty', 'nameEn must be shorter than or equal to 255 characters', 'credits must not be less than 1', 'theoryPeriods must be an integer number', 'labPeriods must not be less than 0', 'exercisePeriods must not be greater than 2147483647', 'projectPeriods must not be less than 0', 'projectPeriods must be an integer number']],
  [CreateCourseDto, { code: 'ZZ101', nameVi: 'a' + NUL + 'b', credits: 3 }, ['nameVi must not contain a null character (U+0000)']],
  [UpdateCourseDto, { confirmImpact: '', credits: null, nameVi: '   ' }, ['nameVi should not be empty', 'credits must not be less than 1', 'credits must be an integer number', 'confirmImpact should not be empty']],
  [CreateRequirementGroupDto, { name: '  ', kind: 'x', officialNotes: 'a'.repeat(2001), creditsTotal: -1, creditsTotalMin: 2.5 }, ['name should not be empty', 'kind must be one of the following values: compulsory, elective', 'officialNotes must be shorter than or equal to 2000 characters', 'creditsTotal must not be less than 0', 'creditsTotalMin must be an integer number']],
  [CreateRequirementGroupDto, { name: 'Core', kind: 'compulsory', creditsTotal: '3' }, ['creditsTotal must be an integer number', 'creditsTotal must not be less than 0']],
  [UpdateRequirementGroupDto, { name: 7, officialNotes: 'a' + NUL }, ['name must be shorter than or equal to 255 characters', 'name must not contain a null character (U+0000)', 'name must be a string', 'officialNotes must not contain a null character (U+0000)']],
  [SetPrerequisitesDto, { prerequisites: 'x' }, ['prerequisites must contain no more than 50 elements', 'prerequisites must be an array']],
  [SetPrerequisitesDto, { prerequisites: [1, 'ZZ101', null] }, ['prerequisites: each value in prerequisites must be a string']],
  [SetPrerequisitesDto, { prerequisites: Array.from({ length: 51 }, (_, i) => 'ZZ' + i) }, ['prerequisites must contain no more than 50 elements']],
  [SetOfferingTermsDto, { terms: [] }, ['terms should not be empty']],
  [SetOfferingTermsDto, { terms: [1, 1, 4, '2'] }, ['terms: each value in terms must be one of the following values: 1, 2, 3', 'terms: each value in terms must be an integer number', "terms: All terms's elements must be unique"]],
  [SetOfferingTermsDto, {}, ['terms: each value in terms must be one of the following values: 1, 2, 3', 'terms: each value in terms must be an integer number', "terms: All terms's elements must be unique", 'terms should not be empty', 'terms must be an array']],
  [CreateProgramDto, { code: 'bad code!', nameVi: 'x', trainingType: 'zzz' }, ['code must be letters A-Z and digits, in parts joined by single hyphens (for example ZZ-PROG-2024)', 'trainingType must be one of the following values: advanced, joint, high_quality, standard']],
  [CreateProgramDto, { code: 'A'.repeat(60), nameVi: 'x', faculty: 'f'.repeat(300) }, ['code must be shorter than or equal to 50 characters', 'faculty must be shorter than or equal to 100 characters']],
  [CreateCohortDto, { cohortYear: 1000, code: '-X-', nameVi: 'x', totalCreditsMin: -5 }, ['cohortYear must not be less than 2000', 'code must be letters A-Z and digits, in parts joined by single hyphens (for example ZZ-PROG-2024)', 'totalCreditsMin must not be less than 0']],
  [CreateCohortDto, { cohortYear: 99999, code: 3, nameVi: '', language: 'x'.repeat(100) }, ['cohortYear must not be greater than 2100', 'code must be letters A-Z and digits, in parts joined by single hyphens (for example ZZ-PROG-2024)', 'code must be shorter than or equal to 50 characters', 'code must be a string', 'nameVi should not be empty', 'language must be shorter than or equal to 10 characters']],
  [UpdateCohortDto, { totalCreditsMin: 2147483648 }, ['totalCreditsMin must not be greater than 2147483647']],
  [CreateCalendarEventDto, { academicYear: 99999, term: 4, kind: 'z', startsOn: '2026-02-30', title: '', sourceUrl: 'http://x', notes: 5 }, ['academicYear must not be greater than 2100', 'term must be one of the following values: 1, 2, 3', 'kind must be one of the following values: term_start, term_end, registration, add_drop, exam_period, holiday, other', 'startsOn must be a date written YYYY-MM-DD', 'title should not be empty', 'sourceUrl must start with https://', 'sourceUrl must be an https:// link', 'notes must be shorter than or equal to 2000 characters', 'notes must not contain a null character (U+0000)', 'notes must be a string']],
  [CreateCalendarEventDto, { academicYear: 1.5, kind: 'registration', startsOn: '2026-09-01', endsOn: 'soon', title: 'a' + NUL, titleEn: 'b'.repeat(400), sourceUrl: 'HTTPS://example.edu.vn/x' }, ['academicYear must not be less than 2000', 'academicYear must be an integer number', 'endsOn must be a date written YYYY-MM-DD', 'title must not contain a null character (U+0000)', 'titleEn must be shorter than or equal to 255 characters', 'sourceUrl must start with https://']],
  [UpdateCalendarEventDto, { academicYear: 1000, title: '   ', sourceUrl: 'https://' + 'a'.repeat(3000) + '.vn' }, ['academicYear must not be less than 2000', 'title should not be empty', 'sourceUrl must be an https:// link', 'sourceUrl must be shorter than or equal to 2048 characters']],
  [ImportConfirmRequestDto, { csv: 1, reviewVersion: '' }, ['csv must be a string', 'reviewVersion should not be empty']],
  [ImportConfirmRequestDto, { csv: 'x', reviewVersion: 'r'.repeat(129), other: true }, ['other: property other should not exist', 'reviewVersion must be shorter than or equal to 128 characters']],
  [ImportPreviewRequestDto, {}, ['csv must be a string']],
];

describe('the message list of an invalid admin body is what it was before fieldErrors', () => {
  it.each(BASE_MESSAGES.map(([dto, body, message], index) => [index, dto.name, dto, body, message] as const))('#%i %s', async (_, __, dto, body, message) => {
    const answer = await refusal(dto, body);
    expect(answer.message).toEqual(message);
    expect((answer.fieldErrors as { message: string }[]).map((error) => error.message)).toEqual(message);
  });
});
