import { describe, expect, it } from 'vitest';
import type { FieldError, ImportRowError } from './api.js';
import { ADMIN_MESSAGES } from './messages.js';
import { describeProblem } from './problem.js';
import type { Problem } from './write.js';

const vi = ADMIN_MESSAGES.vi;
const en = ADMIN_MESSAGES.en;

describe('describeProblem: each reason in words, in both languages', () => {
  it('names the missing permission of a 403 (UC-11 A4)', () => {
    const problem: Problem = { outcome: 'refused', failure: { kind: 'permission', permission: 'catalog_maintainer' } };
    expect(describeProblem(problem, vi)).toMatchObject({
      code: 'permission_required',
      tone: 'bad',
      text: 'Thao tác này cần quyền “Quản lý danh mục học phần”. Tài khoản của bạn không có quyền đó. Chưa lưu gì.',
    });
    expect(describeProblem(problem, en).text).toBe('This needs the “Catalog maintainer” permission. Your account does not hold it. Nothing was saved.');
    expect(describeProblem({ outcome: 'refused', failure: { kind: 'permission', permission: 'program_admin' } }, en).text).toContain('“Program administrator”');
    expect(describeProblem({ outcome: 'refused', failure: { kind: 'permission', permission: 'access_manager' } }, vi).text).toContain('“Quản lý phân quyền”');
    expect(describeProblem({ outcome: 'refused', failure: { kind: 'permission', permission: null } }, en).text).toBe('Your account may not do this. Nothing was saved.');
  });

  it('spells out a prerequisite cycle', () => {
    const problem: Problem = { outcome: 'refused', failure: { kind: 'cycle', cycle: ['ZZ101', 'ZZ103', 'ZZ102', 'ZZ101'] } };
    expect(describeProblem(problem, vi)).toMatchObject({ code: 'prerequisite_cycle', text: expect.stringContaining('Vòng tiên quyết: ZZ101 → ZZ103 → ZZ102 → ZZ101.') });
    expect(describeProblem(problem, en).text).toContain('Prerequisite cycle: ZZ101 → ZZ103 → ZZ102 → ZZ101. Each course in the cycle requires the next one');
  });

  it('sorts the API\'s validation messages by the fields of the form, and keeps the rest to show below', () => {
    const problem: Problem = { outcome: 'refused', failure: { kind: 'validation', details: ['name should not be empty', 'property creditsTotal should not exist'] } };
    expect(describeProblem(problem, vi, ['name', 'kind'])).toEqual({
      code: 'validation_failed',
      tone: 'bad',
      text: 'Máy chủ từ chối giá trị đã nhập. Chưa lưu gì.',
      items: ['property creditsTotal should not exist'],
      serverText: true,
      fields: { name: ['name should not be empty'] },
      reload: false,
    });
  });

  describe('words each field rule the admin forms can break, in the page language', () => {
    const refused = (fieldErrors: FieldError[]): Problem => ({ outcome: 'refused', failure: { kind: 'validation', details: fieldErrors.map((error) => error.message), fieldErrors } });
    const error = (field: string, rule: string, values: FieldError['values'] = {}, each = false): FieldError => ({ field, rule, each, values, message: `${field} broke ${rule}` });
    const labels = { credits: 'Tín chỉ', nameVi: 'Tên tiếng Việt', code: 'Mã chương trình', sourceUrl: 'Liên kết', terms: 'Học kỳ mở' };
    const fields = Object.keys(labels) as (keyof typeof labels)[];

    it.each([
      [error('nameVi', 'isString'), 'Tên tiếng Việt phải là văn bản', 'nameVi must be text'],
      [error('nameVi', 'isNotEmpty'), 'Tên tiếng Việt không được để trống', 'nameVi must not be empty'],
      [error('nameVi', 'maxCodePoints', { max: 255 }), 'Tên tiếng Việt dài tối đa 255 ký tự', 'nameVi may have at most 255 characters'],
      [error('nameVi', 'noNullCharacter'), 'Tên tiếng Việt không được chứa ký tự null (U+0000)', 'nameVi must not contain a null character (U+0000)'],
      [error('credits', 'isInt'), 'Tín chỉ phải là số nguyên', 'credits must be a whole number'],
      [error('credits', 'min', { min: 1 }), 'Tín chỉ phải từ 1 trở lên', 'credits must be at least 1'],
      [error('credits', 'max', { max: 2100 }), 'Tín chỉ không được lớn hơn 2100', 'credits must be at most 2100'],
      [error('credits', 'storableInteger', { max: 2147483647 }), 'Tín chỉ không được lớn hơn 2147483647', 'credits must be at most 2147483647'],
      [error('terms', 'isIn', { allowed: [1, 2, 3] }, true), 'Mỗi giá trị của Học kỳ mở phải thuộc: 1, 2, 3', 'Each value of terms must be one of: 1, 2, 3'],
      [error('terms', 'isArray'), 'Học kỳ mở phải là một danh sách', 'terms must be a list'],
      [error('terms', 'arrayMaxSize', { max: 50 }), 'Học kỳ mở chỉ được có tối đa 50 mục', 'terms may have at most 50 items'],
      [error('terms', 'arrayNotEmpty'), 'Học kỳ mở cần ít nhất một mục', 'terms needs at least one item'],
      [error('terms', 'arrayUnique'), 'Học kỳ mở không được có giá trị lặp lại', 'terms must not repeat a value'],
      [
        error('code', 'matches'),
        'Mã chương trình chỉ gồm chữ A-Z và chữ số, các phần nối với nhau bằng một dấu gạch ngang (ví dụ ZZ-PROG-2024)',
        'code must be letters A-Z and digits, in parts joined by single hyphens (for example ZZ-PROG-2024)',
      ],
      [error('sourceUrl', 'matches'), 'Liên kết phải bắt đầu bằng https://', 'sourceUrl must start with https://'],
      [error('sourceUrl', 'isUrl'), 'Liên kết phải là địa chỉ https://', 'sourceUrl must be an https:// link'],
      [error('sourceUrl', 'isCalendarDate'), 'Liên kết phải là ngày theo định dạng YYYY-MM-DD', 'sourceUrl must be a date written YYYY-MM-DD'],
    ] as const)('$1.rule on $0.field', (fieldError, inVietnamese, inEnglish) => {
      const field = fieldError.field as keyof typeof labels;
      expect(describeProblem(refused([fieldError]), vi, fields, labels).fields[field]).toEqual([inVietnamese]);
      expect(describeProblem(refused([fieldError]), en, fields).fields[field]).toEqual([inEnglish]);
    });

    describe('service rules, on the fields they name', () => {
      const serviceLabels = {
        programId: 'Chương trình',
        courseCode: 'Mã học phần',
        prerequisites: 'Mã các học phần tiên quyết',
        options: 'Phương án',
        directlyAfter: 'Đăng ký ngay sau',
        creditsTotal: 'TC cố định',
        creditsTotalMin: 'TC tối thiểu',
        startsOn: 'Ngày bắt đầu',
        endsOn: 'Ngày kết thúc',
        to: 'Đến ngày',
      };
      const serviceFields = Object.keys(serviceLabels) as (keyof typeof serviceLabels)[];

      it.each([
        [error('programId', 'isUuid'), 'Chương trình phải là một mã UUID', 'programId must be a UUID'],
        [error('courseCode', 'isCourseCode', { value: 'cs.101' }), 'Mã học phần: “cs.101” không phải là mã học phần (chữ A-Z và chữ số, dài 2 đến 20 ký tự)', 'courseCode: “cs.101” is not a course code (letters A-Z and digits, 2 to 20)'],
        [error('prerequisites', 'prerequisiteRepeated', { codes: ['ZZ101', 'ZZ102'] }), 'Mã các học phần tiên quyết có học phần bị lặp lại: ZZ101, ZZ102', 'prerequisites lists a course more than once: ZZ101, ZZ102'],
        [
          error('prerequisites', 'prerequisiteOutsideCurriculum', { codes: ['ZZ999'] }),
          'Mã các học phần tiên quyết có học phần không thuộc khóa này: ZZ999. Hãy gắn học phần vào một nhóm trước',
          'prerequisites has courses that are not in this curriculum: ZZ999. Link them to a group first',
        ],
        [error('options', 'optionCourseRepeated', { codes: ['ZZ101'] }), 'Phương án: một phương án có học phần bị lặp lại: ZZ101', 'options: an option lists a course more than once: ZZ101'],
        [
          error('options', 'optionCourseOutsideGroup', { codes: ['ZZ999', 'ZZ998'] }),
          'Phương án có học phần chưa gắn vào nhóm này: ZZ999, ZZ998. Hãy gắn học phần vào nhóm trước',
          'options has courses that this group does not link: ZZ999, ZZ998. Link them to the group first',
        ],
        [error('directlyAfter', 'directlyAfterItself'), 'Đăng ký ngay sau: một học phần không thể đăng ký ngay sau chính nó', 'directlyAfter: a course cannot be registered right after itself'],
        [
          error('directlyAfter', 'directlyAfterOutsideCurriculum', { codes: ['ZZ999'] }),
          'Đăng ký ngay sau: ZZ999 không thuộc khóa này. Hãy gắn học phần vào một nhóm trước',
          'directlyAfter: ZZ999 is not a course of this cohort. Link it to a group first',
        ],
        [
          error('directlyAfter', 'directlyAfterLoop', { codes: ['ZZ102', 'ZZ101', 'ZZ102'] }),
          'Đăng ký ngay sau: ZZ102 → ZZ101 → ZZ102 tạo thành vòng lặp, học phần nào cũng phải đăng ký ngay sau một học phần khác',
          'directlyAfter: ZZ102 → ZZ101 → ZZ102 would make a loop, each course registered right after another',
        ],
        [error('creditsTotalMin', 'minimumOnCompulsoryGroup'), 'Nhóm bắt buộc lưu tổng tín chỉ cố định, không lưu mức tối thiểu, nên TC tối thiểu phải để trống', 'A compulsory group stores a fixed credit total, not a minimum, so creditsTotalMin must stay empty'],
        [error('creditsTotal', 'fixedTotalOnElectiveGroup'), 'Nhóm tự chọn lưu mức tín chỉ tối thiểu, không lưu tổng cố định, nên TC cố định phải để trống', 'An elective group stores a minimum of credits, not a fixed total, so creditsTotal must stay empty'],
        [error('endsOn', 'endsBeforeStart', { value: '2026-09-06', against: '2026-09-07' }), 'Ngày kết thúc (2026-09-06) không được sớm hơn ngày bắt đầu (2026-09-07)', 'endsOn (2026-09-06) must not be before the first day (2026-09-07)'],
        [error('startsOn', 'startsOutsideAcademicYear', { value: '2028-01-01', academicYear: 2026 }), 'Ngày bắt đầu (2028-01-01) nằm ngoài năm học 2026–2027', 'startsOn (2028-01-01) is outside the academic year 2026–2027'],
        [error('to', 'toBeforeFrom', { value: '2026-09-01', against: '2026-10-01' }), 'Đến ngày (2026-09-01) không được sớm hơn ngày đầu của khoảng lọc (2026-10-01)', 'to (2026-09-01) must not be before the first day of the range (2026-10-01)'],
      ] as const)('$1.rule on $0.field', (fieldError, inVietnamese, inEnglish) => {
        const field = fieldError.field as keyof typeof serviceLabels;
        expect(describeProblem(refused([fieldError]), vi, serviceFields, serviceLabels).fields[field]).toEqual([inVietnamese]);
        expect(describeProblem(refused([fieldError]), en, serviceFields).fields[field]).toEqual([inEnglish]);
      });

      it('shows the English sentence when a service rule comes without the values its wording needs', () => {
        const needing = ['isCourseCode', 'prerequisiteRepeated', 'prerequisiteOutsideCurriculum', 'optionCourseRepeated', 'optionCourseOutsideGroup', 'directlyAfterOutsideCurriculum', 'directlyAfterLoop', 'endsBeforeStart', 'startsOutsideAcademicYear', 'toBeforeFrom'];
        for (const rule of needing) {
          expect(describeProblem(refused([error('endsOn', rule)]), vi, serviceFields, serviceLabels)).toMatchObject({ fields: { endsOn: [`endsOn broke ${rule}`] }, english: [`endsOn broke ${rule}`] });
        }
      });
    });

    it('words a field the form does not have below the form, by its name, and marks no text as English', () => {
      const view = describeProblem(refused([error('creditsTotal', 'whitelistValidation')]), vi, fields, labels);
      expect(view).toMatchObject({ code: 'validation_failed', items: ['Máy chủ không nhận trường creditsTotal'], fields: {}, english: [], serverText: false });
      expect(describeProblem(refused([error('creditsTotal', 'whitelistValidation')]), en).items).toEqual(['The server does not accept the field creditsTotal']);
    });

    it('shows the English sentence for a rule it has no wording for, and marks it as English', () => {
      const unknown = error('nameVi', 'isEmail');
      const matchesElsewhere = error('note', 'matches');
      const view = describeProblem(refused([unknown, error('credits', 'min', { min: 1 }), matchesElsewhere]), vi, fields, labels);
      expect(view).toMatchObject({ fields: { nameVi: ['nameVi broke isEmail'], credits: ['Tín chỉ phải từ 1 trở lên'] }, items: ['note broke matches'], english: ['nameVi broke isEmail', 'note broke matches'], serverText: true });
    });

    it('shows the English sentence when a rule comes without the value its wording needs', () => {
      expect(describeProblem(refused([error('credits', 'min')]), vi, fields, labels)).toMatchObject({ fields: { credits: ['credits broke min'] }, english: ['credits broke min'] });
    });

    it('puts a nested field or an array item under its form field', () => {
      expect(describeProblem(refused([error('terms.1', 'isInt')]), vi, fields, labels).fields).toEqual({ terms: ['Học kỳ mở phải là số nguyên'] });
    });

    describe('a field the form left empty (#556)', () => {
      const leftEmpty = (fieldErrors: FieldError[], emptyFields: string[]): Problem => ({ outcome: 'refused', failure: { kind: 'validation', details: [], fieldErrors }, emptyFields });
      const emptyYear = [error('credits', 'max', { max: 2100 }), error('credits', 'min', { min: 2000 }), error('credits', 'isInt')];

      it('says once that it must not be empty, in place of every rule the missing value broke', () => {
        expect(describeProblem(leftEmpty(emptyYear, ['credits']), vi, fields, labels).fields).toEqual({ credits: ['Tín chỉ không được để trống'] });
        expect(describeProblem(leftEmpty(emptyYear, ['credits']), en, fields).fields).toEqual({ credits: ['credits must not be empty'] });
      });

      it('says it for a rule worded in codes or in a wire format, and for a rule it has no wording for', () => {
        const view = describeProblem(leftEmpty([error('code', 'isIn', { allowed: ['term_start', 'holiday'] }), error('sourceUrl', 'isCalendarDate'), error('nameVi', 'isEmail')], ['code', 'sourceUrl', 'nameVi']), vi, fields, labels);
        expect(view).toMatchObject({
          fields: { code: ['Mã chương trình không được để trống'], sourceUrl: ['Liên kết không được để trống'], nameVi: ['Tên tiếng Việt không được để trống'] },
          english: [],
          serverText: false,
        });
      });

      it('keeps every rule a filled-in value broke', () => {
        expect(describeProblem(leftEmpty([error('credits', 'min', { min: 2000 })], ['nameVi']), en, fields).fields).toEqual({ credits: ['credits must be at least 2000'] });
      });

      it('names the form field of an empty nested value', () => {
        const view = describeProblem(leftEmpty([error('terms.from', 'isInt'), error('terms.from', 'min', { min: 1 })], ['terms.from']), vi, fields, labels);
        expect(view.fields).toEqual({ terms: ['Học kỳ mở không được để trống'] });
      });
    });
  });

  it('says what still uses a referenced item, in the language on screen', () => {
    const problem: Problem = {
      outcome: 'refused',
      failure: { kind: 'conflict', code: 'referenced_item', references: ['ZZ102 requires ZZ101', 'offering terms of ZZ101 are recorded', '2 transcript rows name it', 'a new kind of reference'] },
    };
    expect(describeProblem(problem, vi)).toMatchObject({
      code: 'referenced_item',
      text: 'Chưa gỡ được vì còn chỗ đang dùng mục này. Chưa đổi gì. Gỡ các chỗ sau trước:',
      items: ['ZZ102 cần ZZ101 làm tiên quyết', 'kỳ mở của ZZ101 đã được ghi nhận', '2 dòng bảng điểm ghi học phần này', 'a new kind of reference'],
      serverText: false,
    });
    expect(describeProblem(problem, en).items).toEqual(['ZZ102 requires ZZ101', 'the offering terms of ZZ101 are recorded', '2 transcript rows name this course', 'a new kind of reference']);
  });

  it.each([
    ['duplicate_name', 'Khóa này đã có một nhóm yêu cầu cùng tên. Chưa lưu gì.', 'This cohort already has a requirement group with this name. Nothing was saved.'],
    ['duplicate_code', 'Danh mục đã có học phần mang mã này. Chưa lưu gì.', 'The catalog already has a course with this code. Nothing was saved.'],
    [
      'last_access_manager',
      'Đây là người quản lý phân quyền cuối cùng còn hoạt động. Cấp quyền này cho người khác trước khi thu hồi. Chưa đổi gì.',
      'This is the last active access manager. Grant the permission to someone else before you revoke it. Nothing was changed.',
    ],
    ['recipient_deletion_pending', 'Tài khoản đó đang chờ xóa nên không nhận quyền được. Chưa cấp gì.', 'That account is waiting for deletion, so it cannot receive a permission. Nothing was granted.'],
  ] as const)('words the 409 reason %s', (code, inVietnamese, inEnglish) => {
    const problem: Problem = { outcome: 'refused', failure: { kind: 'conflict', code, references: [] } };
    expect(describeProblem(problem, vi)).toMatchObject({ code, text: inVietnamese, tone: 'bad' });
    expect(describeProblem(problem, en).text).toBe(inEnglish);
  });

  it('words the other refusals, with the code a test script can read', () => {
    expect(describeProblem({ outcome: 'refused', failure: { kind: 'not_found' } }, en)).toMatchObject({ code: 'not_found', text: expect.stringContaining('was not found') });
    expect(describeProblem({ outcome: 'refused', failure: { kind: 'deletion_pending' } }, vi)).toMatchObject({ code: 'account_deletion_pending', text: expect.stringContaining('đang chờ xóa') });
    expect(describeProblem({ outcome: 'refused', failure: { kind: 'refused', status: 429, code: null, details: [] } }, en)).toMatchObject({ code: 'http_429', text: expect.stringContaining('Too many requests') });
    expect(describeProblem({ outcome: 'refused', failure: { kind: 'refused', status: 409, code: 'zz_new_reason', details: ['Something new'] } }, en)).toMatchObject({
      code: 'zz_new_reason',
      text: 'The server refused the request (status 409). Nothing was saved.',
      items: ['Something new'],
      serverText: true,
    });
  });

  it('never says saved for a write that got no answer (UC-11 A7)', () => {
    const notApplied = describeProblem({ outcome: 'not_applied' }, en);
    expect(notApplied).toMatchObject({ code: 'not_applied', tone: 'warn', reload: false });
    expect(notApplied.text).toBe(ADMIN_MESSAGES.en.problem.notApplied);
    const unknown = describeProblem({ outcome: 'unknown' }, vi);
    expect(unknown).toMatchObject({ code: 'unknown', tone: 'warn', reload: true });
    expect(unknown.text).toBe(ADMIN_MESSAGES.vi.problem.unknown);
  });
});

describe('describeProblem: the row errors of a refused CSV file (#154)', () => {
  const file = (errors: ImportRowError[]): Problem => ({ outcome: 'refused', failure: { kind: 'file', details: ['The file has errors'], errors } });
  const CREDITS: ImportRowError = { record: 4, field: 'credits', rule: 'min', values: { min: 1 }, message: 'must not be less than 1' };
  const UNKNOWN_GROUP: ImportRowError = { record: 2, field: 'requirement_group_name', rule: 'unknownGroup', values: { value: 'Nhóm thử' }, message: 'no requirement group of this cohort has this name; a file does not create groups' };
  const DUPLICATE_LINK: ImportRowError = { record: 3, field: 'course_code', rule: 'duplicateLink', values: { codes: ['ZZ101'], record: 2 }, message: 'this group and ZZ101 are in record 2 already; a file names a link once' };

  it('words each row error by its rule, in both languages, with no English of the server', () => {
    const view = describeProblem(file([CREDITS, UNKNOWN_GROUP, DUPLICATE_LINK]), vi);
    expect(view.items).toEqual([
      'Bản ghi 4, cột credits: credits phải từ 1 trở lên',
      'Bản ghi 2, cột requirement_group_name: Khóa này không có nhóm yêu cầu nào tên “Nhóm thử”; tệp không tạo nhóm mới',
      'Bản ghi 3, cột course_code: Học phần ZZ101 đã được gắn vào nhóm này ở bản ghi 2. Mỗi cặp nhóm và học phần chỉ được ghi một lần trong tệp.',
    ]);
    expect(view.serverText).toBe(false);
    expect(describeProblem(file([UNKNOWN_GROUP]), en).items).toEqual(['Record 2, column requirement_group_name: No requirement group of this cohort is named “Nhóm thử”; a file does not create groups']);
  });

  it('keeps the server’s sentence, marked as such, for a rule it does not know or a rule without its values', () => {
    const later: ImportRowError = { record: 5, field: null, rule: 'aRuleFromALaterServer', values: {}, message: 'a later sentence' };
    const bare: ImportRowError = { record: 6, field: null, rule: 'fieldCount', values: {}, message: 'has 3 fields; the template has 2' };
    const view = describeProblem(file([later, bare]), vi);
    expect(view.items).toEqual(['Bản ghi 5: a later sentence', 'Bản ghi 6: has 3 fields; the template has 2']);
    expect(view.serverText).toBe(true);
  });

  it('words each row error by its rule even when the form left fields empty (#556)', () => {
    expect(describeProblem({ outcome: 'refused', failure: { kind: 'file', details: [], errors: [CREDITS] }, emptyFields: ['credits'] }, en).items).toEqual(['Record 4, column credits: credits must be at least 1']);
  });

  it('marks as English only the items that kept the server’s sentence', () => {
    const later: ImportRowError = { record: 5, field: null, rule: 'aRuleFromALaterServer', values: {}, message: 'a later sentence' };
    const view = describeProblem(file([CREDITS, later]), vi);
    expect(view.serverText).toBe(true);
    expect(view.english).toEqual(['Bản ghi 5: a later sentence']);
  });
});
