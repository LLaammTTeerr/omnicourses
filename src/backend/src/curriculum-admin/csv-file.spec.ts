import { HttpException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CATALOG_COURSES_HEADER, CSV_MAX_ALL_RECORDS, CSV_MAX_BYTES, CSV_MAX_RECORDS, GROUP_LINKS_HEADER, readCsv } from './csv-file.js';

const LINKS = 'requirement_group_name,course_code';
const COURSES = CATALOG_COURSES_HEADER.join(',');

function refusal(read: () => unknown): { status: number; code: string; message: string; errors?: { record: number; field: string | null; message: string }[] } {
  try {
    read();
  } catch (error) {
    if (error instanceof HttpException) return { status: error.getStatus(), ...(error.getResponse() as object) } as ReturnType<typeof refusal>;
    throw error;
  }
  throw new Error('the file was accepted');
}

describe('readCsv', () => {
  it('reads quoted commas, doubled quotes and a quoted field that spans lines, with or without a BOM', () => {
    const csv = `${LINKS}\r\n"Group A, part 1",zz101\n"Group ""B""\nsecond line",ZZ102\r\n`;
    const expected = {
      errors: [],
      rows: [
        { record: 2, values: { requirement_group_name: 'Group A, part 1', course_code: 'zz101' } },
        { record: 3, values: { requirement_group_name: 'Group "B"\nsecond line', course_code: 'ZZ102' } },
      ],
    };
    expect(readCsv(csv, GROUP_LINKS_HEADER)).toEqual(expected);
    expect(readCsv(`\uFEFF${csv}`, GROUP_LINKS_HEADER)).toEqual(expected);
  });

  it('numbers records from the header as record 1, whatever line breaks the quoted fields hold', () => {
    for (const eol of ['\n', '\r\n']) {
      const csv = [LINKS, 'Group A,ZZ101', '', '"Group\nB",ZZ102', '"Group\r\nC",ZZ103', '"Group\rD",ZZ104', '"Gr\r\nou\r\np E",ZZ105', 'Group F,ZZ106'].join(eol);
      expect(readCsv(csv, GROUP_LINKS_HEADER).rows.map((r) => [r.record, r.values.requirement_group_name, r.values.course_code])).toEqual([
        [2, 'Group A', 'ZZ101'],
        [3, 'Group\nB', 'ZZ102'],
        [4, 'Group\r\nC', 'ZZ103'],
        [5, 'Group\rD', 'ZZ104'],
        [6, 'Gr\r\nou\r\np E', 'ZZ105'],
        [7, 'Group F', 'ZZ106'],
      ]);
      expect(readCsv(`${csv}${eol}Group G`, GROUP_LINKS_HEADER).errors).toEqual([{ record: 8, field: null, rule: 'fieldCount', values: { count: 1, expected: 2 }, message: 'has 1 fields; the template has 2' }]);
      expect(refusal(() => readCsv(`${csv}${eol}Group G,"ZZ"107`, GROUP_LINKS_HEADER)).errors).toEqual([{ record: 8, field: null, rule: 'csvClosingQuote', values: {}, message: expect.any(String) }]);
    }
  });

  it('trims the edges of a field and keeps the case and the inside of a name; it casts nothing', () => {
    const { rows } = readCsv(`${COURSES}\n  zz101 ,  Nhập môn  Lập trình ," Intro, to Programming ",4,030, ,,\n`, CATALOG_COURSES_HEADER);
    expect(rows).toEqual([
      {
        record: 2,
        values: { code: 'zz101', name_vi: 'Nhập môn  Lập trình', name_en: 'Intro, to Programming', credits: '4', theory_periods: '030', lab_periods: '', exercise_periods: '', project_periods: '' },
      },
    ]);
  });

  it('composes a cell written in decomposed form (NFD), as some macOS tools save Vietnamese', () => {
    const { rows } = readCsv(`${LINKS}\n${'Tự chọn'.normalize('NFD')},ZZ101\n`, GROUP_LINKS_HEADER);
    expect(rows[0]!.values.requirement_group_name).toBe('Tự chọn');
  });

  it('ignores blank lines and records whose fields are all empty, and keeps their numbers', () => {
    const { rows, errors } = readCsv(`${LINKS}\n\n,\n   \n"",""\nGroup A,ZZ101\n\n`, GROUP_LINKS_HEADER);
    expect(errors).toEqual([]);
    expect(rows).toEqual([{ record: 5, values: { requirement_group_name: 'Group A', course_code: 'ZZ101' } }]);
  });

  it('accepts only the exact header of the template', () => {
    const wrong = [
      'course_code,requirement_group_name',
      'requirement_group_name',
      'requirement_group_name,course_code,curriculum_id',
      'requirement_group_name,course_code,program_id',
      'Requirement_Group_Name,course_code',
      ' requirement_group_name,course_code',
      'Group B,ZZ102',
    ];
    for (const header of wrong) {
      const answer = refusal(() => readCsv(`${header}\nGroup A,ZZ101\n`, GROUP_LINKS_HEADER));
      expect([header, answer.status, answer.code]).toEqual([header, 400, 'validation_failed']);
      expect(answer.errors).toEqual([{ record: 1, field: null, rule: 'csvHeader', values: { allowed: [...GROUP_LINKS_HEADER] }, message: `the header must be exactly: ${LINKS}` }]);
    }
    for (const empty of ['', '\uFEFF', '\n\n']) {
      expect(refusal(() => readCsv(empty, GROUP_LINKS_HEADER)).errors).toEqual([{ record: 1, field: null, rule: 'csvHeader', values: { allowed: [...GROUP_LINKS_HEADER] }, message: `the header must be exactly: ${LINKS}` }]);
    }
    expect(refusal(() => readCsv(`${COURSES}\n`, GROUP_LINKS_HEADER)).status).toBe(400);
    expect(refusal(() => readCsv(`${LINKS}\n`, CATALOG_COURSES_HEADER)).status).toBe(400);
    expect(readCsv(`"requirement_group_name","course_code"\n`, GROUP_LINKS_HEADER)).toEqual({ rows: [], errors: [] });
  });

  it('refuses malformed quoting with the record, and without repeating the content', () => {
    const cases: [string, number, string][] = [
      [`${LINKS}\nGroup A,ZZ101\nSECRETNAME,"ZZ"102\n`, 3, 'csvClosingQuote'],
      [`${LINKS}\nSECRET"NAME,ZZ101\n`, 2, 'csvOpeningQuote'],
      [`${LINKS}\nGroup A, "SECRETNAME"\n`, 2, 'csvOpeningQuote'],
      [`${LINKS}\nGroup A,ZZ101\n"SECRETNAME,ZZ102\nGroup C,ZZ103\n`, 3, 'csvQuoteNotClosed'],
    ];
    for (const [csv, record, rule] of cases) {
      const answer = refusal(() => readCsv(csv, GROUP_LINKS_HEADER));
      expect([answer.status, answer.code]).toEqual([400, 'validation_failed']);
      expect(answer.errors).toEqual([{ record, field: null, rule, values: {}, message: expect.any(String) }]);
      expect(JSON.stringify(answer)).not.toContain('SECRET');
    }
  });

  it('says why it refuses the whole file: the header of another template, or quoting it cannot read', () => {
    expect(refusal(() => readCsv(`${COURSES}\nZZ101\n`, GROUP_LINKS_HEADER)).message).toBe('The CSV does not have the header of this template');
    const reasons: [string, string][] = [
      [`${LINKS}\nGroup A,"ZZ"101\n`, 'text follows a closing quote; a quoted field ends at the comma or at the end of the line'],
      [`${LINKS}\nGroup"A,ZZ101\n`, 'a quote appears inside an unquoted field; quote the whole field and double each quote inside it'],
      [`${LINKS}\n"Group A,ZZ101\n`, 'a quoted field of this record is never closed; the file ends inside it'],
    ];
    for (const [csv, reason] of reasons) {
      expect(refusal(() => readCsv(csv, GROUP_LINKS_HEADER))).toMatchObject({ message: 'The CSV is malformed; nothing was read from it', errors: [{ message: reason }] });
    }
  });

  it('reports every record with another field count as a row error, and reads the others', () => {
    const { rows, errors } = readCsv(`${LINKS}\nGroup A\nGroup B,ZZ102\nGroup C,ZZ103,2024\n`, GROUP_LINKS_HEADER);
    expect(errors).toEqual([
      { record: 2, field: null, rule: 'fieldCount', values: { count: 1, expected: 2 }, message: 'has 1 fields; the template has 2' },
      { record: 4, field: null, rule: 'fieldCount', values: { count: 3, expected: 2 }, message: 'has 3 fields; the template has 2' },
    ]);
    expect(rows.map((r) => r.record)).toEqual([3]);
  });

  it('accepts LF and CRLF in one file, and not a lone CR', () => {
    expect(readCsv(`${LINKS}\r\nGroup A,ZZ101\nGroup B,ZZ102\r\n`, GROUP_LINKS_HEADER).rows).toHaveLength(2);
    expect(refusal(() => readCsv(`${LINKS}\rGroup A,ZZ101\r`, GROUP_LINKS_HEADER)).status).toBe(400);
  });

  it('refuses text that is not UTF-8', () => {
    for (const bad of ['\uD800', '\u0000']) {
      const answer = refusal(() => readCsv(`${LINKS}\nGroup${bad}A,ZZ101\n`, GROUP_LINKS_HEADER));
      expect([answer.status, answer.code, answer.errors]).toEqual([400, 'validation_failed', []]);
    }
    expect(readCsv(`${LINKS}\nGroup 😀,ZZ101\n`, GROUP_LINKS_HEADER).rows).toHaveLength(1);
  });

  it('lets exactly 1 MiB of UTF-8 past the size limit and refuses one byte more with 413; the e2e reads a whole 1 MiB file', () => {
    const head = `${LINKS}\nNhóm A,ZZ101\n`;
    const padded = (bytes: number) => head + '\n'.repeat(bytes - Buffer.byteLength(head, 'utf8') - 1) + '\u0000';
    expect(Buffer.byteLength(padded(CSV_MAX_BYTES), 'utf8')).toBe(1024 * 1024);
    const atTheLimit = refusal(() => readCsv(padded(CSV_MAX_BYTES), GROUP_LINKS_HEADER));
    expect([atTheLimit.status, atTheLimit.message]).toEqual([400, 'The CSV is not UTF-8 text']);
    const answer = refusal(() => readCsv(padded(CSV_MAX_BYTES + 1), GROUP_LINKS_HEADER));
    expect([answer.status, answer.code]).toEqual([413, 'payload_too_large']);
    expect(refusal(() => readCsv(`${LINKS}\n${'ó'.repeat(600_000)},ZZ101\n`, GROUP_LINKS_HEADER)).status).toBe(413);
  });

  it('takes exactly 1,000 data records and refuses 1,001 with 413; empty records do not count', () => {
    const records = (n: number) => `${LINKS}\n${Array.from({ length: n }, (_, i) => `Group A,ZZ${i}`).join('\n,\n')}\n`;
    expect(readCsv(records(CSV_MAX_RECORDS), GROUP_LINKS_HEADER).rows).toHaveLength(1000);
    const answer = refusal(() => readCsv(records(CSV_MAX_RECORDS + 1), GROUP_LINKS_HEADER));
    expect([answer.status, answer.code]).toEqual([413, 'payload_too_large']);
  });

  it('reads 2,000 records after the header, empty ones included, refuses 2,001 with 413, and still counts data records below that', () => {
    const mostlyEmpty = (records: number) => `${LINKS}\nGroup A,ZZ101\n${',\n'.repeat(records - 1)}`;
    expect(readCsv(mostlyEmpty(CSV_MAX_ALL_RECORDS), GROUP_LINKS_HEADER).rows).toHaveLength(1);
    expect(refusal(() => readCsv(mostlyEmpty(CSV_MAX_ALL_RECORDS + 1), GROUP_LINKS_HEADER))).toEqual({
      status: 413,
      statusCode: 413,
      code: 'payload_too_large',
      message: 'The CSV has more than 2000 records, empty ones included',
    });
    const dataRecords = `${LINKS}\n${Array.from({ length: CSV_MAX_RECORDS + 1 }, (_, i) => `Group A,ZZ${i}`).join('\n')}\n`;
    expect(refusal(() => readCsv(dataRecords, GROUP_LINKS_HEADER)).message).toBe('The CSV has more than 1000 data records');
  });

  it('refuses 1 MiB of lines that hold one space with 413 at the record ceiling', () => {
    const head = `${LINKS}\n`;
    const csv = head + ' \n'.repeat(Math.floor((CSV_MAX_BYTES - Buffer.byteLength(head, 'utf8')) / 2));
    expect(Buffer.byteLength(csv, 'utf8')).toBeLessThanOrEqual(CSV_MAX_BYTES);
    expect(refusal(() => readCsv(csv, GROUP_LINKS_HEADER))).toMatchObject({ status: 413, message: 'The CSV has more than 2000 records, empty ones included' });
  });
});
