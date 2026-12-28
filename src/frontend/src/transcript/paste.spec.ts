import { describe, expect, it } from 'vitest';
import { MAX_NAME_LENGTH, problems } from './rows.js';
import { parseTermCell, parseTranscriptPaste } from './paste.js';

describe('parseTermCell', () => {
  it.each([
    ['2024-1', { year: 2024, number: 1 }],
    ['2024/2', { year: 2024, number: 2 }],
    ['HK1 2024-2025', { year: 2024, number: 1 }],
    ['HK3 2023–2024', { year: 2023, number: 3 }],
    ['Term 2 2025-2026', { year: 2025, number: 2 }],
    ['2024-2025/1', { year: 2024, number: 1 }],
    ['2024-2025 HK2', { year: 2024, number: 2 }],
  ])('parses %j into %j', (input, expected) => {
    expect(parseTermCell(input)).toEqual(expected);
  });

  it.each(['', '2024', '2024-4', '2024-0', '1999-1', '2101-1', '2024-2026/1', 'HK1 2024-2027', 'Spring 2024'])('rejects %j', (input) => {
    expect(parseTermCell(input)).toBeNull();
  });
});

describe('parseTranscriptPaste (F2 deterministic paste parser, ADR 0007)', () => {
  it('returns empty rows and errors for blank input', () => {
    expect(parseTranscriptPaste('')).toEqual({ rows: [], errors: [] });
    expect(parseTranscriptPaste('   \n\t\n  ')).toEqual({ rows: [], errors: [] });
  });

  it('parses a TSV portal grades paste with header skipping, blank lines, comma decimals, and all result kinds', () => {
    const text = [
      '',
      'Học kỳ\tMã MH\tTên môn học\tTín chỉ\tĐiểm',
      'HK1 2024-2025\t zz101 \tNhập môn lập trình\t4\t8,5',
      '',
      '2024/2\tZZ102\tAnh văn 1\t3\tMiễn',
      '2024-2025/3\tZZ103\tGiáo dục thể chất 1\t2\tĐ',
      '2025-1\tZZ104\tGiải tích 1\t4\tKhông đạt',
      '2025-1\tZZ105\tCấu trúc dữ liệu\t4\tĐang học',
    ].join('\r\n');

    const result = parseTranscriptPaste(text);
    expect(result.errors).toEqual([]);
    expect(result.rows).toEqual([
      { year: 2024, number: 1, courseCode: 'ZZ101', courseName: 'Nhập môn lập trình', credits: '4', result: 'graded', grade: '8.5' },
      { year: 2024, number: 2, courseCode: 'ZZ102', courseName: 'Anh văn 1', credits: '3', result: 'exempt', grade: '' },
      { year: 2024, number: 3, courseCode: 'ZZ103', courseName: 'Giáo dục thể chất 1', credits: '2', result: 'pass', grade: '' },
      { year: 2025, number: 1, courseCode: 'ZZ104', courseName: 'Giải tích 1', credits: '4', result: 'fail', grade: '' },
      { year: 2025, number: 1, courseCode: 'ZZ105', courseName: 'Cấu trúc dữ liệu', credits: '4', result: 'in_progress', grade: '' },
    ]);
    for (const [key, row] of result.rows.entries()) {
      expect(problems({ key, ...row })).toEqual([]);
    }
  });

  it('supports pipe and semicolon tables as well as 7-column (year, termNumber, code, name, credits, result, grade) rows', () => {
    const pipeTable = [
      '| Year | Term | Course Code | Course Name | Credits | Result | Grade |',
      '| 2024 | 1 | zz201 | Linear Algebra | 04 | graded | 9 |',
      '| 2024 | 2 | ZZ202 | Physical Education | 2 | PASS | |',
      '| 2025 | 1 | ZZ203 | Operating Systems | 4 | IN_PROGRESS | |',
    ].join('\n');

    const parsedPipe = parseTranscriptPaste(pipeTable);
    expect(parsedPipe.errors).toEqual([]);
    expect(parsedPipe.rows).toEqual([
      { year: 2024, number: 1, courseCode: 'ZZ201', courseName: 'Linear Algebra', credits: '4', result: 'graded', grade: '9.0' },
      { year: 2024, number: 2, courseCode: 'ZZ202', courseName: 'Physical Education', credits: '2', result: 'pass', grade: '' },
      { year: 2025, number: 1, courseCode: 'ZZ203', courseName: 'Operating Systems', credits: '4', result: 'in_progress', grade: '' },
    ]);

    const semicolonTable = ['Code;Term;Credits'];
    expect(parseTranscriptPaste(semicolonTable.join('\n'))).toEqual({ rows: [], errors: [] });

    const semiData = [
      '2024;1;ZZ301;Discrete Mathematics;4;7.5',
      '2024-2;ZZ302;Foreign Language;3;EXEMPT;',
    ].join('\n');
    expect(parseTranscriptPaste(semiData)).toEqual({
      rows: [
        { year: 2024, number: 1, courseCode: 'ZZ301', courseName: 'Discrete Mathematics', credits: '4', result: 'graded', grade: '7.5' },
        { year: 2024, number: 2, courseCode: 'ZZ302', courseName: 'Foreign Language', credits: '3', result: 'exempt', grade: '' },
      ],
      errors: [],
    });
  });

  it.each([
    ['0', 'graded', '0.0'],
    ['10', 'graded', '10.0'],
    ['8.5', 'graded', '8.5'],
    ['8,5', 'graded', '8.5'],
    ['M', 'exempt', ''],
    ['Miễn', 'exempt', ''],
    ['MIỄN', 'exempt', ''],
    ['exempt', 'exempt', ''],
    ['Đ', 'pass', ''],
    ['Đạt', 'pass', ''],
    ['PASS', 'pass', ''],
    ['P', 'pass', ''],
    ['KĐ', 'fail', ''],
    ['Không đạt', 'fail', ''],
    ['Rớt', 'fail', ''],
    ['FAIL', 'fail', ''],
    ['F', 'fail', ''],
    ['Đang học', 'in_progress', ''],
    ['IN_PROGRESS', 'in_progress', ''],
    ['IP', 'in_progress', ''],
    ['--', 'in_progress', ''],
  ] as const)('maps token %j deterministically to %s (%j)', (token, expectedResult, expectedGrade) => {
    const { rows, errors } = parseTranscriptPaste(`2024-1\tZZ101\tSample Course\t3\t${token}`);
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      { year: 2024, number: 1, courseCode: 'ZZ101', courseName: 'Sample Course', credits: '3', result: expectedResult, grade: expectedGrade },
    ]);
  });

  it('does not mistakenly skip a headerless first row whose course name contains Mã, Code, or Course, even when its term is malformed', () => {
    const { rows, errors } = parseTranscriptPaste('2024-1\tZZ101\tMã hóa và Clean Code Course\t4\t9,0');
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.courseName).toBe('Mã hóa và Clean Code Course');

    const badTermVi = parseTranscriptPaste('2024-4\tCS101\tMã hóa\t4\t8.5');
    expect(badTermVi).toEqual({
      rows: [],
      errors: [{ line: 1, text: '2024-4\tCS101\tMã hóa\t4\t8.5', reason: 'term' }],
    });

    const typoTermEn = parseTranscriptPaste('2O24-1\tCS101\tCode Design\t4\t8.5');
    expect(typoTermEn).toEqual({
      rows: [],
      errors: [{ line: 1, text: '2O24-1\tCS101\tCode Design\t4\t8.5', reason: 'term' }],
    });
  });

  it('splits every line on the delimiter of the first line, so a course name containing | or ; does not shift the columns', () => {
    const semicolonWithPipeName = [
      '2024;1;ZZ401;Seminar | Research Methods;3;8',
      '2024;2;ZZ402;Software Testing;4;7',
    ].join('\n');
    expect(parseTranscriptPaste(semicolonWithPipeName)).toEqual({
      rows: [
        { year: 2024, number: 1, courseCode: 'ZZ401', courseName: 'Seminar | Research Methods', credits: '3', result: 'graded', grade: '8.0' },
        { year: 2024, number: 2, courseCode: 'ZZ402', courseName: 'Software Testing', credits: '4', result: 'graded', grade: '7.0' },
      ],
      errors: [],
    });

    const pipeWithSemicolonName = [
      '| 2024 | 1 | ZZ403 | Ethics; Law and Society | 2 | 9 |',
      '| 2024 | 1 | ZZ404 | Databases | 4 | 6.5 |',
    ].join('\n');
    expect(parseTranscriptPaste(pipeWithSemicolonName).rows.map((row) => row.courseName)).toEqual([
      'Ethics; Law and Society',
      'Databases',
    ]);
  });

  it('reports a caption above the table alone, and does not skip a repeated header', () => {
    const text = [
      'Grade report',
      'Term\tCourse Code\tCourse Name\tCredits\tResult',
      '2024-1\tZZ501\tCompilers\t4\t8.0',
    ].join('\n');
    expect(parseTranscriptPaste(text)).toEqual({
      rows: [{ year: 2024, number: 1, courseCode: 'ZZ501', courseName: 'Compilers', credits: '4', result: 'graded', grade: '8.0' }],
      errors: [
        { line: 1, text: 'Grade report', reason: 'columns' },
        { line: 2, text: 'Term\tCourse Code\tCourse Name\tCredits\tResult', reason: 'term' },
      ],
    });

    const header = 'Term\tCourse Code\tCourse Name\tCredits\tResult';
    const repeated = parseTranscriptPaste([header, '2024-1\tZZ502\tGraphics\t4\t7.0', header].join('\n'));
    expect(repeated.rows).toHaveLength(1);
    expect(repeated.errors.map((error) => error.line)).toEqual([3]);
  });

  it.each(['Trang chủ | Kết quả học tập', 'Học kỳ 1; Năm học 2024-2025'])('reads a tab-separated table under the caption %j, which has another delimiter', (caption) => {
    expect(parseTranscriptPaste([caption, '2024-1\tZZ501\tCompilers\t4\t8.0'].join('\n'))).toEqual({
      rows: [{ year: 2024, number: 1, courseCode: 'ZZ501', courseName: 'Compilers', credits: '4', result: 'graded', grade: '8.0' }],
      errors: [{ line: 1, text: caption, reason: 'columns' }],
    });
  });

  it('reads a semicolon table that has a tab on a blank line', () => {
    expect(parseTranscriptPaste(['2024-1;ZZ501;Compilers;4;8.0', '\t', '2024-2;ZZ502;Networks;3;7.5'].join('\n'))).toEqual({
      rows: [
        { year: 2024, number: 1, courseCode: 'ZZ501', courseName: 'Compilers', credits: '4', result: 'graded', grade: '8.0' },
        { year: 2024, number: 2, courseCode: 'ZZ502', courseName: 'Networks', credits: '3', result: 'graded', grade: '7.5' },
      ],
      errors: [],
    });
  });

  it.each([
    { caption: 'Copied\tfrom portal', captionFirst: false },
    { caption: 'Copied\tfrom portal', captionFirst: true },
    { caption: 'Trang chủ | Kết quả học tập', captionFirst: true },
  ])('keeps a semicolon row when the caption $caption (first: $captionFirst) has a stray delimiter', ({ caption, captionFirst }) => {
    const row = '2024-1;ZZ101;Sample Course;3;8';
    const lines = captionFirst ? [caption, row] : [row, caption];
    expect(parseTranscriptPaste(lines.join('\n'))).toEqual({
      rows: [{ year: 2024, number: 1, courseCode: 'ZZ101', courseName: 'Sample Course', credits: '3', result: 'graded', grade: '8.0' }],
      errors: [{ line: lines.indexOf(caption) + 1, text: caption, reason: 'columns' }],
    });
  });

  it('never drops or guesses malformed lines, reporting 1-based line numbers and specific reasons', () => {
    const text = [
      'Term\tCourse Code\tCourse Name\tCredits\tResult',
      '2024-1\tZZ101\tValid First\t4\t8.0',
      'only\tthree\tcolumns',
      '2024-4\tZZ102\tBad Term\t3\t8.0',
      '2024-1\tZZ-BAD!\tBad Code\t3\t8.0',
      '2024-1\tZZ103\t   \t3\t8.0',
      '2024-1\tZZ104\tBad Credits\t35\t8.0',
      '2024-1\tZZ105\tMissing Result\t3\t',
      '2024-1\tZZ106\tGrade Over Ten\t3\t10.5',
      '2024\t1\tZZ107\tContradictory Pass With Grade\t3\tPASS\t9.0',
      '2025-1\tZZ108\tValid Last\t3\tMiễn',
    ].join('\n');

    const { rows, errors } = parseTranscriptPaste(text);
    expect(rows).toEqual([
      { year: 2024, number: 1, courseCode: 'ZZ101', courseName: 'Valid First', credits: '4', result: 'graded', grade: '8.0' },
      { year: 2025, number: 1, courseCode: 'ZZ108', courseName: 'Valid Last', credits: '3', result: 'exempt', grade: '' },
    ]);
    expect(errors).toEqual([
      { line: 3, text: 'only\tthree\tcolumns', reason: 'columns' },
      { line: 4, text: '2024-4\tZZ102\tBad Term\t3\t8.0', reason: 'term' },
      { line: 5, text: '2024-1\tZZ-BAD!\tBad Code\t3\t8.0', reason: 'courseCode' },
      { line: 6, text: '2024-1\tZZ103\t   \t3\t8.0', reason: 'courseName' },
      { line: 7, text: '2024-1\tZZ104\tBad Credits\t35\t8.0', reason: 'credits' },
      { line: 8, text: '2024-1\tZZ105\tMissing Result\t3\t', reason: 'result' },
      { line: 9, text: '2024-1\tZZ106\tGrade Over Ten\t3\t10.5', reason: 'grade' },
      { line: 10, text: '2024\t1\tZZ107\tContradictory Pass With Grade\t3\tPASS\t9.0', reason: 'grade' },
    ]);
  });
});

const tsv = (...cells: string[]): string => cells.join('\t');
const SAMPLE_NAME = 'Sample Course';
const sampleRow = { year: 2024, number: 1, courseCode: 'ZZ101', courseName: SAMPLE_NAME, credits: '3', result: 'graded', grade: '8.0' } as const;

describe('parseTermCell, more spellings', () => {
  it.each([
    ['HK1 2024', { year: 2024, number: 1 }],
    ['HK2 (2024 - 2025)', { year: 2024, number: 2 }],
    ['HK1/2024-2025', { year: 2024, number: 1 }],
    ['Học kỳ 1 2024-2025', { year: 2024, number: 1 }],
    ['Học kỳ 1 2024-2025'.normalize('NFD'), { year: 2024, number: 1 }],
    ['HọcKỳ 2 2024-2025', { year: 2024, number: 2 }],
    ['2024 HK1', { year: 2024, number: 1 }],
    ['2024 HK 3', { year: 2024, number: 3 }],
    ['2024 Học kỳ 2', { year: 2024, number: 2 }],
    ['2024 HọcKỳ 2', { year: 2024, number: 2 }],
    ['2024 - 2025 / HK 1', { year: 2024, number: 1 }],
    ['2024-2025/Học kỳ 2', { year: 2024, number: 2 }],
    ['2024-2025/HọcKỳ 2', { year: 2024, number: 2 }],
    ['2024-2025 Học kỳ 3', { year: 2024, number: 3 }],
    ['2024-2025 HọcKỳ 3', { year: 2024, number: 3 }],
    ['2024-2025 HK 1', { year: 2024, number: 1 }],
    ['2000-1', { year: 2000, number: 1 }],
    ['2100-3', { year: 2100, number: 3 }],
  ])('parses %j into %j', (input, expected) => {
    expect(parseTermCell(input)).toEqual(expected);
  });

  it.each(['12024-2025/1', '2024-2025/12', 'XHK1 2024-2025', 'HK1 2024-2025x', 'HK12 2024-2025', '1999 HK1', '12024 HK1', '2024 HK12'])(
    'rejects %j',
    (input) => {
      expect(parseTermCell(input)).toBeNull();
    },
  );
});

describe('parseTranscriptPaste, year and term in separate cells', () => {
  it.each([
    ['2024-2025', '1', { year: 2024, number: 1 }],
    ['2024 – 2025', '2', { year: 2024, number: 2 }],
    ['2024', 'HK 2', { year: 2024, number: 2 }],
    ['2024', 'Học kỳ 3', { year: 2024, number: 3 }],
    ['2024', 'HọcKỳ 1', { year: 2024, number: 1 }],
  ])('reads year %j and term %j as %j', (year, term, expected) => {
    expect(parseTranscriptPaste(tsv(year, term, 'ZZ101', SAMPLE_NAME, '3', '8'))).toEqual({ rows: [{ ...sampleRow, ...expected }], errors: [] });
  });

  it.each([
    ['2024-2026', '1'],
    ['1999-2000', '1'],
    ['12024', '1'],
    ['12024-2025', '1'],
    ['2024-20256', '1'],
    ['abcd', '1'],
    ['2024', '4'],
    ['2024', '12'],
    ['2024', '41'],
  ])('reports year %j with term %j as a term error', (year, term) => {
    const line = tsv(year, term, 'ZZ101', SAMPLE_NAME, '3', '8');
    expect(parseTranscriptPaste(line)).toEqual({ rows: [], errors: [{ line: 1, text: line, reason: 'term' }] });
  });
});

describe('parseTranscriptPaste, result and grade in separate cells', () => {
  it.each([
    ['', '8.5', 'graded', '8.5'],
    ['Có điểm', '7', 'graded', '7.0'],
    ['Fail', '', 'fail', ''],
    ['Pass', '--', 'pass', ''],
    ['In progress', '', 'in_progress', ''],
    ['Không  đạt', '', 'fail', ''],
  ] as const)('reads result %j with grade %j as %s %j', (result, grade, expectedResult, expectedGrade) => {
    const { rows, errors } = parseTranscriptPaste(tsv('2024', '1', 'ZZ101', SAMPLE_NAME, '3', result, grade));
    expect(errors).toEqual([]);
    expect(rows).toEqual([{ ...sampleRow, result: expectedResult, grade: expectedGrade }]);
  });

  it.each([
    ['', '', 'result'],
    ['', '--', 'result'],
    ['xyz', '', 'result'],
    ['graded', '11', 'grade'],
    ['Miễn', '9', 'grade'],
    ['Fail', '4', 'grade'],
    ['In progress', '7', 'grade'],
  ])('reports result %j with grade %j as a %s error', (result, grade, reason) => {
    const line = tsv('2024', '1', 'ZZ101', SAMPLE_NAME, '3', result, grade);
    expect(parseTranscriptPaste(line)).toEqual({ rows: [], errors: [{ line: 1, text: line, reason }] });
  });
});

describe('parseTranscriptPaste, empty cells at the end of a row', () => {
  const oneTermCell = ['2024-1', 'ZZ101', SAMPLE_NAME, '3'];
  const yearAndTermCells = ['2024', '1', 'ZZ101', SAMPLE_NAME, '3'];

  it.each([
    ['one term cell, grade and an empty grade cell', tsv(...oneTermCell, '8', ''), 'graded', '8.0'],
    ['one term cell, grade and two empty cells', tsv(...oneTermCell, '8', '', ''), 'graded', '8.0'],
    ['one term cell, grade and three empty cells', tsv(...oneTermCell, '8', '', '', ''), 'graded', '8.0'],
    ['one term cell, result, grade and an empty cell', tsv(...oneTermCell, '', '8', ''), 'graded', '8.0'],
    ['one term cell, pass and two empty cells', tsv(...oneTermCell, 'Đạt', '', ''), 'pass', ''],
    ['year and term cells, grade and an empty grade cell', tsv(...yearAndTermCells, '8', ''), 'graded', '8.0'],
    ['year and term cells, grade and two empty cells', tsv(...yearAndTermCells, '8', '', ''), 'graded', '8.0'],
    ['year and term cells, result, grade and an empty cell', tsv(...yearAndTermCells, 'PASS', '', ''), 'pass', ''],
    ['a pipe row with an empty last cell', '| 2024-1 | ZZ101 | Sample Course | 3 | 8 | |', 'graded', '8.0'],
    ['a semicolon row with two empty last cells', '2024-1;ZZ101;Sample Course;3;8;;', 'graded', '8.0'],
  ])('reads %s', (_label, line, result, grade) => {
    expect(parseTranscriptPaste(line)).toEqual({ rows: [{ ...sampleRow, result, grade }], errors: [] });
  });

  it.each([
    ['year and term cells without a result', tsv(...yearAndTermCells, ''), 'result'],
    ['year and term cells without a result, with an empty grade cell', tsv(...yearAndTermCells, '', ''), 'result'],
    ['year and term cells without a result, with two empty cells more', tsv(...yearAndTermCells, '', '', ''), 'result'],
    ['one term cell without a result', tsv(...oneTermCell, ''), 'result'],
    ['one term cell without a result, with two empty cells more', tsv(...oneTermCell, '', '', ''), 'result'],
    ['a grade over ten before an empty cell', tsv(...oneTermCell, '10.5', ''), 'grade'],
    ['an unknown result before an empty cell', tsv(...oneTermCell, 'xyz', ''), 'result'],
    ['a filled cell after a complete row', tsv(...yearAndTermCells, '', '8', 'x'), 'columns'],
    ['a filled cell after a complete row with one term cell', tsv(...oneTermCell, '', '8', 'x'), 'columns'],
  ])('reports %s as a %s error', (_label, line, reason) => {
    expect(parseTranscriptPaste(line)).toEqual({ rows: [], errors: [{ line: 1, text: line, reason }] });
  });
});

describe('parseTranscriptPaste, a single result cell', () => {
  it.each([
    ['xyz', 'result'],
    ['A8', 'result'],
    ['8A', 'result'],
    [' 10.5 ', 'grade'],
    ['+11', 'grade'],
    ['11', 'grade'],
    ['10.55', 'grade'],
  ])('reports %j as a %s error', (cell, reason) => {
    const line = tsv('2024-1', 'ZZ101', SAMPLE_NAME, '3', cell);
    expect(parseTranscriptPaste(line).errors).toEqual([{ line: 1, text: line, reason }]);
  });
});

describe('parseTranscriptPaste, course names', () => {
  it('takes a name of the longest allowed length and refuses one character more', () => {
    const longest = 'x'.repeat(MAX_NAME_LENGTH);
    expect(parseTranscriptPaste(tsv('2024-1', 'ZZ101', longest, '3', '8')).rows).toEqual([{ ...sampleRow, courseName: longest }]);
    expect(parseTranscriptPaste(tsv('2024-1', 'ZZ101', `${longest}x`, '3', '8')).errors.map((error) => error.reason)).toEqual(['courseName']);
  });
});

describe('parseTranscriptPaste, delimiters', () => {
  it.each([
    ['a pipe row without outer pipes', '2024-1|ZZ101|Sample Course|3|8', SAMPLE_NAME],
    ['an indented markdown row', '  | 2024-1 | ZZ101 | Sample Course | 3 | 8 |  ', SAMPLE_NAME],
    ['a pipe row with as many semicolons as pipes', '2024-1|ZZ101|A;B;C;D;E|3|8', 'A;B;C;D;E'],
    ['a pipe row with only an opening pipe', '| 2024-1 | ZZ101 | Sample Course | 3 | 8', SAMPLE_NAME],
    ['a pipe row with only a closing pipe', '2024-1 | ZZ101 | Sample Course | 3 | 8 |', SAMPLE_NAME],
  ])('reads %s', (_label, line, courseName) => {
    expect(parseTranscriptPaste(line)).toEqual({ rows: [{ ...sampleRow, courseName }], errors: [] });
  });

  it('reads a year-and-term row whose closing pipe ends a blank grade cell', () => {
    expect(parseTranscriptPaste('2024 | 1 | ZZ101 | Sample Course | 3 | PASS |')).toEqual({ rows: [{ ...sampleRow, result: 'pass', grade: '' }], errors: [] });
  });
});

describe('parseTranscriptPaste, the header line', () => {
  const dataLine = tsv('2024-1', 'ZZ101', SAMPLE_NAME, '3', '8');
  const parsedData = { rows: [sampleRow], errors: [] };

  it.each(['Mã', 'MãMH', 'MãHọcPhần', 'Course', 'CourseCode', 'Credit', 'Tín chỉ', 'TínChỉ'])('skips a header whose only header word is %j', (word) => {
    expect(parseTranscriptPaste([tsv('Học kỳ', word, 'Tên', 'Số', 'Điểm'), dataLine].join('\n'))).toEqual(parsedData);
  });

  it('skips a header that names the grade scale with a number', () => {
    expect(parseTranscriptPaste([tsv('Học kỳ', 'Mã MH', 'Tên môn học', 'Tín chỉ', 'Điểm (hệ 10)'), dataLine].join('\n'))).toEqual(parsedData);
  });

  it('skips a header of two cells', () => {
    expect(parseTranscriptPaste([tsv('Mã MH', 'Tín chỉ'), dataLine].join('\n'))).toEqual(parsedData);
  });

  it('finds the header below a line of spaces', () => {
    expect(parseTranscriptPaste(['   ', tsv('Học kỳ', 'Mã MH', 'Tên môn học', 'Tín chỉ', 'Điểm'), dataLine].join('\n'))).toEqual(parsedData);
  });

  it('reports a caption of one cell even when it has a header word', () => {
    expect(parseTranscriptPaste(['Course list', dataLine].join('\n'))).toEqual({ ...parsedData, errors: [{ line: 1, text: 'Course list', reason: 'columns' }] });
  });

  it.each([
    ['a valid term', tsv('HK1 2024-2025', 'ZZ-1', 'Code Review', 'x', 'y'), 'courseCode'],
    ['a first cell that starts with a digit', tsv(' 2024-4', 'ZZ-1', 'Code Review', 'x', 'y'), 'term'],
    ['a credit count', tsv('HK4 2024', 'ZZ-1', 'Code Review', '12', 'y'), 'term'],
    ['a grade', tsv('HK4 2024', 'ZZ-1', 'Code Review', 'x', '8.5'), 'term'],
    ['a course code', tsv('HK4 2024', 'ZZ101', 'Code Review', 'x', 'y'), 'term'],
  ])('reports a first line with a header word and %s instead of skipping it', (_label, line, reason) => {
    expect(parseTranscriptPaste(line)).toEqual({ rows: [], errors: [{ line: 1, text: line, reason }] });
  });

  it.each([
    ['a tab-separated row', tsv('HK4 2024', 'ZZ-1', 'Code Review', 'x', 'y')],
    ['a pipe row', '| HK4 2024 | ZZ-1 | Course Design Studio | x | y |'],
    ['a semicolon row', 'HK4 2024;ZZ-1;Tín chỉ tự chọn;x;y'],
  ])('reports %s whose header word sits inside a longer cell', (_label, line) => {
    expect(parseTranscriptPaste(line)).toEqual({ rows: [], errors: [{ line: 1, text: line, reason: 'term' }] });
  });

  it.each([
    ['Code', tsv('HK4 2024', 'ZZ-1', 'Code', 'x', 'y')],
    ['Mã môn học', tsv('HK4 2024', 'ZZ-1', 'Mã môn học', 'x', 'y')],
    ['Mã', tsv('HK4 2024', 'ZZ-1', 'Mã', 'x', 'y')],
    ['Credits', '| HK4 2024 | ZZ-1 | Credits | x | y |'],
    ['Course', 'HK4 2024;ZZ-1;Course;x;y'],
    ['Tín chỉ in a six-cell row', tsv('HK4 2024', 'ZZ-1', 'Tín chỉ', 'x', 'y', 'z')],
    ['Code in a six-cell row with a year cell', tsv('Năm 2024', 'Kỳ tư', 'ZZ-1', 'Code', 'x', 'y')],
    ['Course in a seven-cell row', tsv('Năm 2024', 'Kỳ tư', 'ZZ-1', 'Course', 'x', 'y', 'z')],
  ])('reports a first row whose course name is the header word %s', (_label, line) => {
    expect(parseTranscriptPaste(line).errors).toEqual([{ line: 1, text: line, reason: 'term' }]);
  });

  it('skips a header that names the course code column "Mã môn học"', () => {
    expect(parseTranscriptPaste([tsv('Học kỳ', 'Mã môn học', 'Tên môn học', 'Số TC', 'Điểm'), dataLine].join('\n'))).toEqual(parsedData);
  });

  it('skips a six-cell header that labels the credits column', () => {
    expect(parseTranscriptPaste([tsv('Năm học', 'Học kỳ', 'Mã MH', 'Tên môn học', 'Tín chỉ', 'Điểm'), dataLine].join('\n'))).toEqual(parsedData);
  });

  it('skips a header whose header phrase fills a cell between spaces', () => {
    expect(parseTranscriptPaste([tsv('Học kỳ', '  Mã  MH ', 'Tên', 'Số', 'Điểm'), dataLine].join('\n'))).toEqual(parsedData);
  });
});
