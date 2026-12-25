import { type Options, parse } from 'csv-parse/sync';
import { composed } from '../common/field-validators.js';
import { importRejected, type ImportRowErrorDto, payloadTooLarge, rowError } from './admin-errors.js';
import type { ImportRowRule } from './import-row-rules.js';
import type { CourseField } from './catalog-admin.dto.js';

const KIB = 1024;
export const MIB = KIB * KIB;
export const inKiB = (bytes: number): string => `${bytes / KIB} KiB`;
export const inMiB = (bytes: number): string => `${bytes / MIB} MiB`;

export const CSV_MAX_BYTES = MIB;
export const CSV_MAX_RECORDS = 1000;
export const CSV_MAX_ALL_RECORDS = 2 * CSV_MAX_RECORDS;
const HEADER_RECORDS = 1;
const MOST_RECORDS_READ = HEADER_RECORDS + CSV_MAX_ALL_RECORDS;

export const CATALOG_COLUMNS = {
  code: 'code',
  nameVi: 'name_vi',
  nameEn: 'name_en',
  credits: 'credits',
  theoryPeriods: 'theory_periods',
  labPeriods: 'lab_periods',
  exercisePeriods: 'exercise_periods',
  projectPeriods: 'project_periods',
} as const satisfies Record<'code' | CourseField, string>;
export type CatalogColumn = (typeof CATALOG_COLUMNS)[keyof typeof CATALOG_COLUMNS];
export const CATALOG_COURSES_HEADER: readonly CatalogColumn[] = Object.values(CATALOG_COLUMNS);
export const GROUP_LINKS_HEADER = ['requirement_group_name', 'course_code'] as const;

export type GroupLinkColumn = (typeof GROUP_LINKS_HEADER)[number];

export interface CsvRow<C extends string> {
  record: number;
  values: Record<C, string>;
}

export interface CsvFile<C extends string> {
  rows: CsvRow<C>[];
  errors: ImportRowErrorDto[];
}

const PARSER_OPTIONS: Options = {
  bom: true,
  delimiter: ',',
  quote: '"',
  escape: '"',
  record_delimiter: ['\r\n', '\n'],
  relax_quotes: false,
  relax_column_count: true,
  skip_empty_lines: true,
  trim: false,
  cast: false,
  columns: false,
  info: true,
  to: MOST_RECORDS_READ + 1,
};

const PARSE_ERRORS: Record<string, { rule: ImportRowRule; message: string }> = {
  CSV_INVALID_CLOSING_QUOTE: { rule: 'csvClosingQuote', message: 'text follows a closing quote; a quoted field ends at the comma or at the end of the line' },
  INVALID_OPENING_QUOTE: { rule: 'csvOpeningQuote', message: 'a quote appears inside an unquoted field; quote the whole field and double each quote inside it' },
  CSV_QUOTE_NOT_CLOSED: { rule: 'csvQuoteNotClosed', message: 'a quoted field of this record is never closed; the file ends inside it' },
};
const MALFORMED = { rule: 'csvMalformed', message: 'the CSV is malformed here' } as const;

const LONE_SURROGATE = /[\uD800-\uDFFF]/u;

export function readCsv<C extends string>(csv: string, header: readonly C[]): CsvFile<C> {
  if (Buffer.byteLength(csv, 'utf8') > CSV_MAX_BYTES) throw payloadTooLarge(`The CSV is larger than ${inMiB(CSV_MAX_BYTES)} of UTF-8 text`);
  if (LONE_SURROGATE.test(csv) || csv.includes('\u0000')) throw importRejected('The CSV is not UTF-8 text', []);

  const parsed = parseRecords(csv);
  if (parsed.length > MOST_RECORDS_READ) throw payloadTooLarge(`The CSV has more than ${CSV_MAX_ALL_RECORDS} records, empty ones included`);
  const records = parsed.map(({ record }, index) => ({ record: index + 1, cells: record.map((cell) => composed(cell).trim()), raw: record }));
  const dataRecords = records.slice(1).filter((dataRecord) => dataRecord.cells.some((cell) => cell !== ''));
  if (dataRecords.length > CSV_MAX_RECORDS) throw payloadTooLarge(`The CSV has more than ${CSV_MAX_RECORDS} data records`);

  const first = records[0];
  if (!first || first.raw.length !== header.length || first.raw.some((cell, i) => cell !== header[i])) {
    const message = `the header must be exactly: ${header.join(',')}`;
    throw importRejected('The CSV does not have the header of this template', [rowError(1, null, 'csvHeader', message, { allowed: [...header] })]);
  }
  return rowsOf(dataRecords, header);
}

function parseRecords(csv: string): { record: string[] }[] {
  try {
    return parse(csv, PARSER_OPTIONS) as unknown as { record: string[] }[];
  } catch (error) {
    const { code, records } = error as { code?: string; records?: number };
    const { rule, message } = PARSE_ERRORS[code ?? ''] ?? MALFORMED;
    throw importRejected('The CSV is malformed; nothing was read from it', [rowError((records ?? 0) + 1, null, rule, message)]);
  }
}

function rowsOf<C extends string>(dataRecords: { record: number; cells: string[] }[], header: readonly C[]): CsvFile<C> {
  const file: CsvFile<C> = { rows: [], errors: [] };
  for (const { record, cells } of dataRecords) {
    if (cells.length !== header.length) {
      file.errors.push(rowError(record, null, 'fieldCount', `has ${cells.length} fields; the template has ${header.length}`, { count: cells.length, expected: header.length }));
    } else {
      file.rows.push({ record, values: Object.fromEntries(header.map((column, i) => [column, cells[i]])) as Record<C, string> });
    }
  }
  return file;
}
