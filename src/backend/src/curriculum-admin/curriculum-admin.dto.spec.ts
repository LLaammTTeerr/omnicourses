import type { Type } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { flattenErrors, validateStrict } from '../common/api-requests.js';
import { UpdateCourseDto } from './catalog-admin.dto.js';
import { ImportConfirmRequestDto } from './csv-import.dto.js';
import { RegistrationRuleDto } from '../curriculum/curriculum.dto.js';
import { CreateRequirementGroupDto, SetGroupOptionsDto, UpdateRequirementGroupDto } from './curriculum-admin.dto.js';

const messages = async (dto: Type<object>, body: object) => flattenErrors((await validateStrict<object>(dto, body)).errors ?? []);
const INT4_MAX = 2_147_483_647;
const OFFICIAL_NOTES_LIMIT = 2000;
const TOKEN_LIMIT = 128;

describe('requirement-group credit totals', () => {
  const group = { name: 'Nhóm thử', kind: 'elective' };

  it('accepts a whole number from 0, or null, on create and update', async () => {
    for (const value of [0, 16, INT4_MAX, null]) {
      expect(await messages(CreateRequirementGroupDto, { ...group, creditsTotal: value, creditsTotalMin: value })).toEqual([]);
      expect(await messages(UpdateRequirementGroupDto, { creditsTotal: value, creditsTotalMin: value })).toEqual([]);
    }
  });

  it('refuses a negative number, a fraction, text and a number above what the database stores', async () => {
    for (const [dto, base] of [[CreateRequirementGroupDto, group], [UpdateRequirementGroupDto, {}]] as const) {
      for (const field of ['creditsTotal', 'creditsTotalMin']) {
        expect(await messages(dto, { ...base, [field]: -1 })).toEqual([`${field} must not be less than 0`]);
        expect(await messages(dto, { ...base, [field]: 2.5 })).toEqual([`${field} must be an integer number`]);
        expect(await messages(dto, { ...base, [field]: '16' })).toEqual(expect.arrayContaining([`${field} must be an integer number`]));
        expect(await messages(dto, { ...base, [field]: INT4_MAX + 1 })).toEqual([`${field} must not be greater than ${INT4_MAX}`]);
      }
    }
  });
});

describe('code-point length bounds on notes and review tokens', () => {
  const FIELDS: [Type<object>, object, string, number][] = [
    [CreateRequirementGroupDto, { name: 'Nhóm thử', kind: 'elective' }, 'officialNotes', OFFICIAL_NOTES_LIMIT],
    [UpdateRequirementGroupDto, {}, 'officialNotes', OFFICIAL_NOTES_LIMIT],
    [UpdateCourseDto, {}, 'confirmImpact', TOKEN_LIMIT],
    [ImportConfirmRequestDto, { csv: 'code\nZZ101\n' }, 'reviewVersion', TOKEN_LIMIT],
  ];

  it('bounds officialNotes to 2000 code points and confirmImpact / reviewVersion to 128 code points', async () => {
    for (const [dto, base, field, max] of FIELDS) {
      for (const value of ['x'.repeat(max + 1), 'x'.repeat(max - 1) + '\u2764\uFE0F', '\u{1F600}'.repeat(max + 1)]) {
        expect([dto.name, field, await messages(dto, { ...base, [field]: value })]).toEqual([
          dto.name,
          field,
          [`${field} must be shorter than or equal to ${max} characters`],
        ]);
      }
      for (const value of ['x'.repeat(max), '\u{1F600}'.repeat(max), 'x'.repeat(max - 2) + '\u2764\uFE0F']) {
        expect([dto.name, field, await messages(dto, { ...base, [field]: value })]).toEqual([dto.name, field, []]);
      }
    }
  });
});

describe('registration rules and group options (ADR 0022)', () => {
  const rule = { earliest: { yearOfStudy: 4, number: 2 }, creditMinimum: { credits: 140, from: { year: 2026, number: 1 } }, isInternship: false, directlyAfter: null };
  const SMALLINT_MAX = 32_767;
  const MAX_OPTIONS = 20;

  it('accepts a whole rule, and one with no earliest term or no credit minimum', async () => {
    expect(await messages(RegistrationRuleDto, rule)).toEqual([]);
    expect(await messages(RegistrationRuleDto, { earliest: null, creditMinimum: null, isInternship: true, directlyAfter: null })).toEqual([]);
    expect(await messages(RegistrationRuleDto, { ...rule, directlyAfter: 'CS469' })).toEqual([]);
    expect(await messages(RegistrationRuleDto, { ...rule, earliest: { yearOfStudy: SMALLINT_MAX, number: 3 } })).toEqual([]);
  });

  it('refuses what the database checks refuse: a missing half, a term outside 1–3, a year of study below 1, a minimum of 0 and a start year outside 2000–2100', async () => {
    const cases: [object, string][] = [
      [{ ...rule, earliest: { yearOfStudy: 4 } }, 'earliest.number must be one of the following values: 1, 2, 3'],
      [{ ...rule, earliest: { yearOfStudy: 4, number: 4 } }, 'earliest.number must be one of the following values: 1, 2, 3'],
      [{ ...rule, earliest: { yearOfStudy: 0, number: 1 } }, 'earliest.yearOfStudy must not be less than 1'],
      [{ ...rule, earliest: { yearOfStudy: SMALLINT_MAX + 1, number: 1 } }, `earliest.yearOfStudy must not be greater than ${SMALLINT_MAX}`],
      [{ ...rule, creditMinimum: { credits: 0, from: { year: 2026, number: 1 } } }, 'creditMinimum.credits must not be less than 1'],
      [{ ...rule, creditMinimum: { credits: INT4_MAX + 1, from: { year: 2026, number: 1 } } }, `creditMinimum.credits must not be greater than ${INT4_MAX}`],
      [{ ...rule, creditMinimum: { credits: 140 } }, 'creditMinimum.from must be a term'],
      [{ ...rule, creditMinimum: { credits: 140, from: { year: 1999, number: 1 } } }, 'creditMinimum.from.year must not be less than 2000'],
      [{ ...rule, creditMinimum: { credits: 140, from: { year: 2101, number: 1 } } }, 'creditMinimum.from.year must not be greater than 2100'],
      [{ ...rule, creditMinimum: { credits: 140, from: { year: 2026, number: 0 } } }, 'creditMinimum.from.number must be one of the following values: 1, 2, 3'],
    ];
    for (const [body, message] of cases) expect(await messages(RegistrationRuleDto, body)).toEqual([message]);
  });

  it('needs every field of the rule, null where nothing is recorded, and no other', async () => {
    expect(await messages(RegistrationRuleDto, { creditMinimum: null, isInternship: false, directlyAfter: null })).toEqual(['earliest must be a term of study or null']);
    expect(await messages(RegistrationRuleDto, { earliest: null, isInternship: false, directlyAfter: null })).toEqual(['creditMinimum must be a credit minimum or null']);
    expect(await messages(RegistrationRuleDto, { earliest: null, creditMinimum: null, directlyAfter: null })).toEqual(['isInternship must be a boolean value']);
    expect(await messages(RegistrationRuleDto, { earliest: null, creditMinimum: null, isInternship: false })).toEqual(['directlyAfter must be a course code or null']);
    expect(await messages(RegistrationRuleDto, { ...rule, directlyAfter: 7 })).toEqual(['directlyAfter must be a course code or null']);
    expect(await messages(RegistrationRuleDto, { ...rule, followsCourse: 'ZZ101' })).toEqual(['followsCourse: property followsCourse should not exist']);
  });

  it('takes a list of non-empty options, and refuses anything else', async () => {
    expect(await messages(SetGroupOptionsDto, { options: [] })).toEqual([]);
    expect(await messages(SetGroupOptionsDto, { options: [['CS468'], ['CS469', 'CS470']] })).toEqual([]);
    expect(await messages(SetGroupOptionsDto, { options: [['CS468'], []] })).toEqual(['options: each value in options should not be empty']);
    expect(await messages(SetGroupOptionsDto, { options: ['CS468'] })).toEqual(['options: each value in options should not be empty']);
    expect(await messages(SetGroupOptionsDto, { options: 'CS468' })).toEqual(expect.arrayContaining(['options must be an array']));
    expect(await messages(SetGroupOptionsDto, { options: Array.from({ length: MAX_OPTIONS + 1 }, () => ['CS468']) })).toEqual([`options must contain no more than ${MAX_OPTIONS} elements`]);
  });
});
