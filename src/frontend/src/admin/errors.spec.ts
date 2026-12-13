import { describe, expect, it } from 'vitest';
import { HttpError } from '../api.js';
import { byField } from '../api.js';
import { readFailure, readReference } from './errors.js';
import { ADMIN_MESSAGES } from './messages.js';
import references from '../../../backend/test/fixtures/admin-references.json';

const answer = (status: number, body: Record<string, unknown> | null) =>
  new HttpError('/admin/x', status, 'PUT', typeof body?.message === 'string' ? [body.message] : ((body?.message as string[] | undefined) ?? []), typeof body?.code === 'string' ? body.code : null, body);

describe('readFailure (ADR 0011, "Validation, errors and removal")', () => {
  it('has no answer for a network error, a timeout and a server error: the outcome of a write is unknown', () => {
    expect(readFailure(new TypeError('Failed to fetch'))).toEqual({ kind: 'no_answer' });
    expect(readFailure(new DOMException('The operation timed out.', 'TimeoutError'))).toEqual({ kind: 'no_answer' });
    expect(readFailure(answer(500, { statusCode: 500, message: 'Internal server error' }))).toEqual({ kind: 'no_answer' });
    expect(readFailure(answer(502, null))).toEqual({ kind: 'no_answer' });
  });

  it('reads a session that ended', () => {
    expect(readFailure(answer(401, { statusCode: 401, message: 'Unauthorized' }))).toEqual({ kind: 'signed_out' });
  });

  it('reads the field messages of 400 validation_failed', () => {
    const failure = readFailure(answer(400, { statusCode: 400, code: 'validation_failed', message: ['name should not be empty', 'property creditsTotal should not exist'] }));
    expect(failure).toEqual({ kind: 'validation', details: ['name should not be empty', 'property creditsTotal should not exist'] });
  });

  it('carries the field and rule of each message when the answer lists them, dropping an entry it cannot read', () => {
    const credits = { field: 'credits', rule: 'min', each: false, values: { min: 1 }, message: 'credits must not be less than 1' };
    const terms = { field: 'terms', rule: 'isIn', each: true, values: { allowed: [1, 2, 3], other: 'x' }, message: 'terms: each value in terms must be one of the following values: 1, 2, 3' };
    const failure = readFailure(answer(400, { statusCode: 400, code: 'validation_failed', message: [credits.message, terms.message], fieldErrors: [credits, terms, { field: 'x' }] }));
    expect(failure).toEqual({ kind: 'validation', details: [credits.message, terms.message], fieldErrors: [credits, { ...terms, values: { allowed: [1, 2, 3] } }] });
  });

  it('still reads a refused CSV file as a file failure, with its rows', () => {
    const errors = [{ record: 3, field: 'credits', rule: 'isInt', values: {}, message: 'must be an integer number' }];
    expect(readFailure(answer(400, { statusCode: 400, code: 'validation_failed', message: 'The file has errors', errors }))).toEqual({ kind: 'file', details: ['The file has errors'], errors });
  });

  it('reads the values of a service rule and drops badly typed entries', () => {
    const entry = { field: 'prerequisites', rule: 'prerequisiteOutsideCurriculum', each: false, message: 'x' };
    const fieldErrors = [
      { ...entry, values: { value: 'ZZ101', against: 'ZZPROG2024', codes: ['ZZ102', 7, 'ZZ103'], academicYear: 2026 } },
      { ...entry, values: { value: 5, against: 6, codes: 'ZZ102', academicYear: '2026' } },
    ];
    const failure = readFailure(answer(400, { statusCode: 400, code: 'validation_failed', message: ['x'], fieldErrors }));
    expect(failure).toEqual({
      kind: 'validation',
      details: ['x'],
      fieldErrors: [
        { ...entry, values: { value: 'ZZ101', against: 'ZZPROG2024', codes: ['ZZ102', 'ZZ103'], academicYear: 2026 } },
        { ...entry, values: {} },
      ],
    });
  });

  it('keeps the limit a max rule names, and drops one that is not a number', () => {
    const entry = { field: 'count', rule: 'max', each: false, message: 'count must not be greater than 9' };
    const failure = readFailure(answer(400, { statusCode: 400, code: 'validation_failed', message: [entry.message], fieldErrors: [{ ...entry, values: { max: 9 } }, { ...entry, values: { max: '9' } }] }));
    expect(failure).toEqual({ kind: 'validation', details: [entry.message], fieldErrors: [{ ...entry, values: { max: 9 } }, { ...entry, values: {} }] });
  });

  it('reads a prerequisite cycle by its code, though it is a 400 and not a 409', () => {
    const failure = readFailure(answer(400, { statusCode: 400, code: 'prerequisite_cycle', cycle: ['ZZ101', 'ZZ103', 'ZZ102', 'ZZ101'], message: 'Prerequisite cycle: ZZ101 → ZZ103 → ZZ102 → ZZ101' }));
    expect(failure).toEqual({ kind: 'cycle', cycle: ['ZZ101', 'ZZ103', 'ZZ102', 'ZZ101'] });
  });

  it.each(['program_admin', 'catalog_maintainer', 'access_manager'] as const)('names the missing permission %s of a 403', (permission) => {
    expect(readFailure(answer(403, { statusCode: 403, code: 'permission_required', permission, message: 'x' }))).toEqual({ kind: 'permission', permission });
  });

  it('keeps a 403 it cannot name as a missing permission, without a name', () => {
    expect(readFailure(answer(403, { statusCode: 403, code: 'permission_required', permission: 'root', message: 'x' }))).toEqual({ kind: 'permission', permission: null });
    expect(readFailure(answer(403, { statusCode: 403, code: 'account_deletion_pending', message: 'x' }))).toEqual({ kind: 'deletion_pending' });
  });

  it('reads not found from the admin routes and from the read routes, which send no code', () => {
    expect(readFailure(answer(404, { statusCode: 404, code: 'not_found', message: 'No account has this ID' }))).toEqual({ kind: 'not_found' });
    expect(readFailure(answer(404, { statusCode: 404, message: 'No course has this code', error: 'Not Found' }))).toEqual({ kind: 'not_found' });
  });

  it('reads a 400 that names no code as a validation failure with its messages', () => {
    expect(readFailure(answer(400, { statusCode: 400, message: ['name must be a string'], error: 'Bad Request' }))).toEqual({ kind: 'validation', details: ['name must be a string'] });
  });

  it.each(['duplicate_name', 'duplicate_code', 'duplicate_internship', 'last_access_manager', 'recipient_deletion_pending'] as const)('reads the 409 reason %s', (code) => {
    expect(readFailure(answer(409, { statusCode: 409, code, message: 'x' }))).toEqual({ kind: 'conflict', code, references: [] });
  });

  it('reads what still uses a referenced item', () => {
    const failure = readFailure(answer(409, { statusCode: 409, code: 'referenced_item', message: 'x', references: ['ZZ102 requires ZZ101', 7] }));
    expect(failure).toEqual({ kind: 'conflict', code: 'referenced_item', references: ['ZZ102 requires ZZ101'] });
  });

  it('reads the curricula a shared course change reaches, and whether the review is out of date', () => {
    const affectedCurricula = [{ curriculumId: '00000000-0000-4000-8000-0000000000c1', curriculumCode: 'ZZPROG2024', programCode: 'ZZPROG', cohortYear: 2024 }];
    expect(readFailure(answer(409, { statusCode: 409, code: 'impact_confirmation_required', message: 'x', affectedCurricula, reviewVersion: 'zz-v1' }))).toEqual({
      kind: 'impact',
      changed: false,
      affected: affectedCurricula,
      reviewVersion: 'zz-v1',
    });
    expect(readFailure(answer(409, { statusCode: 409, code: 'impact_changed', message: 'x', affectedCurricula: [], reviewVersion: 'zz-v2' }))).toEqual({
      kind: 'impact',
      changed: true,
      affected: [],
      reviewVersion: 'zz-v2',
    });
  });

  it('does not confirm an impact answer it cannot read', () => {
    const failure = readFailure(answer(409, { statusCode: 409, code: 'impact_confirmation_required', message: 'x', affectedCurricula: [{ curriculumId: 1 }] }));
    expect(failure).toEqual({ kind: 'refused', status: 409, code: 'impact_confirmation_required', details: ['x'] });
  });

  it('keeps a refusal it does not know as a refusal, with its code', () => {
    expect(readFailure(answer(409, { statusCode: 409, code: 'zz_new_reason', message: 'Something new' }))).toEqual({ kind: 'refused', status: 409, code: 'zz_new_reason', details: ['Something new'] });
    expect(readFailure(answer(429, { statusCode: 429, message: 'ThrottlerException: Too Many Requests' }))).toMatchObject({ kind: 'refused', status: 429, code: null });
  });
});

describe('byField', () => {
  const fields = ['name', 'nameVi', 'credits', 'prerequisites'] as const;

  it('puts each message under the field it starts with, and the rest apart', () => {
    expect(
      byField(
        ['nameVi should not be empty', 'credits must not be less than 1', 'credits must be an integer number', 'prerequisites: ZZ900 not a course of this curriculum; link it to a group first', 'property code should not exist'],
        fields,
      ),
    ).toEqual({
      fields: {
        nameVi: ['nameVi should not be empty'],
        credits: ['credits must not be less than 1', 'credits must be an integer number'],
        prerequisites: ['prerequisites: ZZ900 not a course of this curriculum; link it to a group first'],
      },
      other: ['property code should not exist'],
    });
  });

  it('does not take nameVi for name, and reads an indexed field', () => {
    expect(byField(['nameVi must be shorter than or equal to 255 characters', 'prerequisites[0]: "x y" is not a course code (letters A-Z and digits, 2 to 20)'], fields)).toEqual({
      fields: { nameVi: ['nameVi must be shorter than or equal to 255 characters'], prerequisites: ['prerequisites[0]: "x y" is not a course code (letters A-Z and digits, 2 to 20)'] },
      other: [],
    });
  });
});

describe('readReference', () => {
  it.each([
    ['ZZ102 requires ZZ101', { kind: 'requires', course: 'ZZ102', needs: 'ZZ101' }],
    ['prerequisites of ZZ101 are recorded', { kind: 'own_prerequisites', course: 'ZZ101' }],
    ['offering terms of ZZ101 are recorded', { kind: 'own_terms', course: 'ZZ101' }],
    ['registration rules of ZZ101 are recorded', { kind: 'own_registration_rules', course: 'ZZ101' }],
    ['an option of the group names ZZ101', { kind: 'group_option', course: 'ZZ101' }],
    ['ZZ202 is registered right after ZZ101', { kind: 'followed_by', course: 'ZZ202', after: 'ZZ101' }],
    ['ZZ404 is the internship', { kind: 'internship', course: 'ZZ404' }],
    ['links ZZ101', { kind: 'links', course: 'ZZ101' }],
    ['linked in ZZPROG2024', { kind: 'linked_in', curriculum: 'ZZPROG2024' }],
    ['2 curricula record its prerequisites', { kind: 'count', what: 'prerequisite_lists', count: 2 }],
    ['1 courses require it', { kind: 'count', what: 'required_by', count: 1 }],
    ['3 offering-term rows name it', { kind: 'count', what: 'offering_terms', count: 3 }],
    ['4 transcript rows name it', { kind: 'count', what: 'transcript_rows', count: 4 }],
    ['1 saved plans place it', { kind: 'count', what: 'plans', count: 1 }],
    ['2 registration-rule rows name it', { kind: 'count', what: 'registration_rules', count: 2 }],
    ['1 group-option rows name it', { kind: 'count', what: 'group_options', count: 1 }],
    ['2 registration rules place a course right after it', { kind: 'count', what: 'followed_by', count: 2 }],
    ['2 saved plans use it', { kind: 'group_plans', count: 2 }],
    ['saved plans use it', { kind: 'group_plans', count: null }],
    ['2 overflow rules name it', { kind: 'group_overflows', count: 2 }],
    ['overflow rules name it', { kind: 'group_overflows', count: null }],
    ['1 combined-minimum rules name it', { kind: 'group_combined_minimums', count: 1 }],
    ['combined-minimum rules name it', { kind: 'group_combined_minimums', count: null }],
    ['counting_rule:ZZ101', { kind: 'counting_rule', course: 'ZZ101' }],
  ])('reads "%s"', (text, reference) => {
    expect(readReference(text)).toEqual(reference);
  });

  it.each(references)('reads "%s", a sentence the API builds', (text) => {
    expect(readReference(text).kind).not.toBe('other');
  });

  it('keeps a sentence it does not know as the API wrote it', () => {
    expect(readReference('5 new things name it')).toEqual({ kind: 'other', text: '5 new things name it' });
  });

  it('words the saved plans that use a group in both languages, with and without a number', () => {
    const say = (lang: 'vi' | 'en', text: string) => ADMIN_MESSAGES[lang].reference(readReference(text));
    expect(say('en', '3 saved plans use it')).toBe('3 saved plans use this group');
    expect(say('en', '1 saved plans use it')).toBe('1 saved plan uses this group');
    expect(say('en', 'saved plans use it')).toBe('saved plans use this group');
    expect(say('vi', '3 saved plans use it')).toBe('3 lộ trình đã lưu đang dùng nhóm này');
    expect(say('vi', 'saved plans use it')).toBe('có lộ trình đã lưu đang dùng nhóm này');
  });

  it('words the course that is already the internship in both languages (#452)', () => {
    const say = (lang: 'vi' | 'en') => ADMIN_MESSAGES[lang].reference(readReference('ZZ404 is the internship'));
    expect(say('en')).toBe('ZZ404 is the internship of the cohort');
    expect(say('vi')).toBe('ZZ404 đang là học phần thực tập của khóa');
  });

  it('words the rules that name a group and the counting rule of a course in both languages', () => {
    const say = (lang: 'vi' | 'en', text: string) => ADMIN_MESSAGES[lang].reference(readReference(text));
    expect(say('en', '2 overflow rules name it')).toBe('2 overflow rules name this group');
    expect(say('en', '1 overflow rules name it')).toBe('1 overflow rule names this group');
    expect(say('en', 'combined-minimum rules name it')).toBe('combined-minimum rules name this group');
    expect(say('en', '1 combined-minimum rules name it')).toBe('1 combined-minimum rule names this group');
    expect(say('en', 'counting_rule:ZZ101')).toBe('the course ZZ101 has its own GPA or credit-counting rule');
    expect(say('vi', '1 overflow rules name it')).toBe('1 quy tắc chuyển tín chỉ dư nhắc đến nhóm này');
    expect(say('vi', 'overflow rules name it')).toBe('có quy tắc chuyển tín chỉ dư nhắc đến nhóm này');
    expect(say('vi', 'combined-minimum rules name it')).toBe('có quy tắc tín chỉ tối thiểu chung nhắc đến nhóm này');
    expect(say('vi', '3 combined-minimum rules name it')).toBe('3 quy tắc tín chỉ tối thiểu chung nhắc đến nhóm này');
    expect(say('vi', 'counting_rule:ZZ101')).toBe('học phần ZZ101 có quy tắc tính điểm hoặc tín chỉ riêng');
  });

  it('words the registration rules and group options that name a course in both languages (#449)', () => {
    const say = (lang: 'vi' | 'en', text: string) => ADMIN_MESSAGES[lang].reference(readReference(text));
    expect(say('en', 'registration rules of ZZ101 are recorded')).toBe('the registration rules of ZZ101 are recorded');
    expect(say('en', 'an option of the group names ZZ101')).toBe('an option of the group names the course ZZ101');
    expect(say('en', '1 registration-rule rows name it')).toBe('1 registration-rule row names this course');
    expect(say('en', '3 group-option rows name it')).toBe('3 group-option rows name this course');
    expect(say('vi', 'registration rules of ZZ101 are recorded')).toBe('điều kiện đăng ký của ZZ101 đã được ghi nhận');
    expect(say('vi', 'an option of the group names ZZ101')).toBe('một phương án của nhóm có học phần ZZ101');
    expect(say('vi', '2 registration-rule rows name it')).toBe('2 dòng điều kiện đăng ký ghi học phần này');
    expect(say('vi', '2 group-option rows name it')).toBe('2 dòng phương án của nhóm ghi học phần này');
  });

});

describe('readFailure for the CSV import and the program routes (UC-11 A1, A2, A9)', () => {
  it('keeps the record-numbered errors of a file the API could not read', () => {
    const failure = readFailure(
      answer(400, { statusCode: 400, code: 'validation_failed', message: 'The CSV does not have the header of this template', errors: [{ record: 1, field: null, rule: 'csvHeader', values: { allowed: ['a', 'b'], extra: 1 }, message: 'the header must be exactly: a,b' }, { record: 'x' }, { record: 2, field: null, message: 'from an older server' }] }),
    );
    expect(failure).toEqual({
      kind: 'file',
      details: ['The CSV does not have the header of this template'],
      errors: [
        { record: 1, field: null, rule: 'csvHeader', values: { allowed: ['a', 'b'] }, message: 'the header must be exactly: a,b' },
        { record: 2, field: null, rule: '', values: {}, message: 'from an older server' },
      ],
    });
  });

  it('keeps the record a duplicate points to and the field counts of a short record, and drops values that are not numbers', () => {
    const duplicate = { record: 4, field: 'code', rule: 'duplicateCourse', values: { record: 2 }, message: 'record 2 already names this course' };
    const short = { record: 5, field: null, rule: 'fieldCount', values: { count: 7, expected: 8 }, message: 'the record has 7 fields, the template 8' };
    const garbled = { record: 6, field: null, rule: 'fieldCount', values: { record: '2', count: '7', expected: null }, message: 'x' };
    const failure = readFailure(answer(400, { statusCode: 400, code: 'validation_failed', message: 'The file has errors', errors: [duplicate, short, garbled] }));
    expect(failure).toEqual({ kind: 'file', details: ['The file has errors'], errors: [duplicate, short, { ...garbled, values: {} }] });
  });

  it('reads a 409 impact_changed without a new review as a changed import, to preview again', () => {
    expect(readFailure(answer(409, { statusCode: 409, code: 'impact_changed', message: 'x' }))).toEqual({ kind: 'review_changed' });
  });

  it('reads a 413 as too large, whatever the body', () => {
    expect(readFailure(answer(413, { statusCode: 413, code: 'payload_too_large', message: 'x' }))).toEqual({ kind: 'too_large' });
    expect(readFailure(answer(413, { statusCode: 413, code: 'payload_too_large', message: 'request entity too large' }))).toEqual({ kind: 'too_large' });
    expect(readFailure(answer(413, null))).toEqual({ kind: 'too_large' });
  });

  it('reads a 415 as a compressed body', () => {
    expect(readFailure(answer(415, { statusCode: 415, code: 'unsupported_content_encoding', message: 'x' }))).toEqual({ kind: 'compressed' });
  });

  it('reads a second cohort of the same year as a conflict', () => {
    expect(readFailure(answer(409, { statusCode: 409, code: 'duplicate_cohort', message: 'x' }))).toEqual({ kind: 'conflict', code: 'duplicate_cohort', references: [] });
  });
});
