import { describe, expect, it } from 'vitest';
import { IMPORT_MAX_BYTES, type ImportFileType } from './api.js';
import { countDataIn, countDataRecords, countRecordsAfterHeader, hasSampleRows, headerLine, overLimit, readCsvFile, templateHref, templateName, utf8Bytes } from './csv-file.js';

const MON_IN_WINDOWS_1258 = new Uint8Array([0x4d, 0xf4, 0x6e]);

describe('reading an import file in the browser (UC-11 A9)', () => {
  it('decodes UTF-8 and drops a BOM, as the API does', async () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('code,name_vi\nZZ101,Môn thử\n')]);
    expect(await readCsvFile(new Blob([bytes]))).toEqual({ ok: true, text: 'code,name_vi\nZZ101,Môn thử\n' });
  });

  it('refuses bytes that are not UTF-8, instead of turning them into replacement characters', async () => {
    expect(await readCsvFile(new Blob([MON_IN_WINDOWS_1258]))).toEqual({ ok: false, reason: 'not_utf8' });
  });

  it('counts the data records, not the lines: a quoted field may hold a line break, and an empty record is not one', () => {
    expect(countDataRecords('code,name\n')).toBe(0);
    expect(countDataRecords('code,name\nZZ101,a\nZZ102,b')).toBe(2);
    expect(countDataRecords('code,name\r\nZZ101,"two\r\nlines"\r\n,\r\n\r\nZZ102,"say ""hi"""\r\n')).toBe(2);
    expect(countDataRecords('a,b\n"",""\n" ",x\n')).toBe(1);
  });

  it('finds the header and the data records as the API does: an empty line above the header is skipped, and a record of spaces is not data', () => {
    expect(countDataRecords('\ncode,name\nZZ101,a\nZZ102,b\n')).toBe(2);
    expect(countDataRecords('\r\n\r\ncode,name\r\nZZ101,a\r\n')).toBe(1);
    expect(countDataRecords('code,name\nZZ101,a\n   \n" ",""\n')).toBe(1);
  });

  it('counts the records one at a time as the parser yields them, without holding the whole file in memory', () => {
    const read: boolean[] = [];
    function* records(): Generator<readonly string[]> {
      for (let index = 0; index < 4; index++) {
        if (index > 0) expect(read[index - 1], `record ${index - 1} read before record ${index} is parsed`).toBe(true);
        read[index] = false;
        const record = index % 2 === 0 ? ['ZZ101', 'a'] : [''];
        yield new Proxy(record, { get: (target, key) => { read[index] = true; return Reflect.get(target, key); } });
      }
    }
    expect(countDataIn(records())).toBe(1);
  });

  it('measures the size in UTF-8 bytes, as the API does', () => {
    expect(utf8Bytes('Môn')).toBe(4);
  });

  it('compares complete CSV records even when a quoted field contains a sample line', () => {
    const header = '"requirement_group_name","course_code"';
    const example = 'Nhóm thử ZZ,ZZ102';
    const otherGroup = `"Nhóm ""thử""\n${example}\nkhác",ZZ102`;
    expect(hasSampleRows([header, otherGroup].join('\n'))).toBe(false);
    expect(hasSampleRows([header, otherGroup, example].join('\n'))).toBe(true);
  });

  it('counts every record after the header as the API does: a record of commas, of spaces or of an empty quoted field is one, a blank line is not', () => {
    expect(countRecordsAfterHeader('')).toBe(0);
    expect(countRecordsAfterHeader('code,name\n\n\r\n')).toBe(0);
    expect(countRecordsAfterHeader('code,name\nZZ101,a\n,\n \n""\n\r\n\nZZ102,b')).toBe(5);
    expect(countRecordsAfterHeader('\n\r\ncode,name\r\n"two\n\nlines",x\r\n')).toBe(1);
    expect(countRecordsAfterHeader('code,name\n\r')).toBe(1);
  });

  it('stops only a file over a limit of the API: 1 MiB of UTF-8, 1,000 data records, or 2,000 records after the header, empty ones included', () => {
    const header = 'requirement_group_name,course_code\n';
    expect(overLimit(header + 'Nhóm thử,ZZ101\n'.repeat(1000))).toBeNull();
    expect(overLimit(header + 'Nhóm thử,ZZ101\n'.repeat(1001))).toEqual({ limit: 'records', records: 1001 });
    expect(overLimit(header + '"Nhóm\nthử",ZZ101\n'.repeat(1000))).toBeNull();
    expect(overLimit('\n' + header + 'Nhóm thử,ZZ101\n'.repeat(1000))).toBeNull();
    const big = 'a'.repeat(IMPORT_MAX_BYTES);
    expect(overLimit(big)).toBeNull();
    expect(overLimit(`${big}ô`)).toEqual({ limit: 'bytes', bytes: IMPORT_MAX_BYTES + 2 });

    const oneDataRecord = `${header}Nhóm thử,ZZ101\n`;
    expect(overLimit(oneDataRecord + ',\n'.repeat(1999))).toBeNull();
    expect(overLimit(oneDataRecord + '\n'.repeat(5000) + ',\n'.repeat(1999))).toBeNull();
    expect(overLimit(oneDataRecord + ',\n'.repeat(2000))).toEqual({ limit: 'allRecords', records: 2001 });
    expect(overLimit(oneDataRecord + ' \n'.repeat(1000) + '"",""\n'.repeat(1000))).toEqual({ limit: 'allRecords', records: 2001 });
    expect(overLimit(header + 'Nhóm thử,ZZ101\n'.repeat(1001) + ',\n'.repeat(1000))).toEqual({ limit: 'records', records: 1001 });
  });

  it.each([
    {
      type: 'catalog_courses',
      header: 'code,name_vi,name_en,credits,theory_periods,lab_periods,exercise_periods,project_periods',
      rows: ['ZZ101,Học phần thử ZZ101,Test course ZZ101,4,30,,,', 'ZZ102,Học phần thử ZZ102,,3,,,,'],
      filename: 'omnicourse-catalog-courses-template.csv',
    },
    {
      type: 'group_links',
      header: 'requirement_group_name,course_code',
      rows: ['Nhóm thử ZZ,ZZ101', 'Nhóm thử ZZ,ZZ102'],
      filename: 'omnicourse-group-links-template.csv',
    },
  ] satisfies { type: ImportFileType; header: string; rows: string[]; filename: string }[])('builds a UTF-8 sample for $type with the exact header and synthetic records', ({ type, header, rows, filename }) => {
    expect(headerLine(type)).toBe(header);
    expect(templateName(type)).toBe(filename);
    const href = templateHref(type);
    expect(href.startsWith('data:text/csv;charset=utf-8,')).toBe(true);
    const csv = decodeURIComponent(href.slice(href.indexOf(',') + 1));
    expect(csv).toBe([header, ...rows, ''].join('\r\n'));
    expect(countDataRecords(csv)).toBe(rows.length);
    expect(overLimit(csv)).toBeNull();

    const [head, ...records] = csv.trimEnd().split('\r\n').map((line) => line.split(','));
    for (const record of records) {
      expect(record).toHaveLength(head!.length);
      const code = type === 'catalog_courses' ? record[0] : record[1];
      expect(code).toMatch(/^ZZ/);
      if (type === 'catalog_courses') {
        expect(Number.isInteger(Number(record[3]))).toBe(true);
        expect(Number(record[3])).toBeGreaterThanOrEqual(1);
      }
    }
  });
});
