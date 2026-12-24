import { IMPORT_FILE_TYPES, IMPORT_HEADERS, IMPORT_MAX_ALL_RECORDS, IMPORT_MAX_BYTES, IMPORT_MAX_RECORDS, type ImportFileType } from './api.js';

type ReadFile = { ok: true; text: string } | { ok: false; reason: 'not_utf8' | 'unreadable' };

export function readCsvFile(file: Blob): Promise<ReadFile> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        resolve({ ok: true, text: new TextDecoder('utf-8', { fatal: true }).decode(reader.result as ArrayBuffer) });
      } catch {
        resolve({ ok: false, reason: 'not_utf8' });
      }
    };
    reader.onerror = () => resolve({ ok: false, reason: 'unreadable' });
    reader.readAsArrayBuffer(file);
  });
}

export const utf8Bytes = (text: string): number => new TextEncoder().encode(text).length;

const CSV_TOKEN = /"([^"]*(?:""[^"]*)*)("?)|,|\r?\n|[^",\r\n]+|\r/g;

function* csvRecords(text: string): Generator<string[]> {
  let record: string[] = [];
  let field = '';
  let recordStart = 0;
  const endRecord = () => {
    const ended = [...record, field.trim()];
    [record, field] = [[], ''];
    return ended;
  };
  for (const match of text.matchAll(CSV_TOKEN)) {
    const [token, quoted, closingQuote] = match;
    if (quoted !== undefined) {
      if (!closingQuote) return;
      field += quoted.replaceAll('""', '"');
    } else if (token === ',') {
      record.push(field.trim());
      field = '';
    } else if (token.endsWith('\n')) {
      if (match.index > recordStart) yield endRecord();
      recordStart = match.index + token.length;
    } else field += token;
  }
  if (recordStart < text.length) yield endRecord();
}

const isEmptyLine = (record: readonly string[]): boolean => record.length === 1 && record[0] === '';
const hasData = (record: readonly string[]): boolean => record.some((cell) => cell.trim() !== '');

export function countDataIn(records: Iterable<readonly string[]>): number {
  let headerSeen = false;
  let count = 0;
  for (const record of records) {
    if (isEmptyLine(record)) continue;
    if (headerSeen && hasData(record)) count++;
    headerSeen = true;
  }
  return count;
}

export const countDataRecords = (text: string): number => countDataIn(csvRecords(text));

const HEADER_RECORDS = 1;

export function countRecordsAfterHeader(text: string): number {
  const records = csvRecords(text);
  let count = 0;
  while (!records.next().done) count++;
  return Math.max(0, count - HEADER_RECORDS);
}

export type OverLimit = { limit: 'bytes'; bytes: number } | { limit: 'records' | 'allRecords'; records: number };

export function overLimit(text: string): OverLimit | null {
  const bytes = utf8Bytes(text);
  if (bytes > IMPORT_MAX_BYTES) return { limit: 'bytes', bytes };
  const records = countDataRecords(text);
  if (records > IMPORT_MAX_RECORDS) return { limit: 'records', records };
  const allRecords = countRecordsAfterHeader(text);
  return allRecords > IMPORT_MAX_ALL_RECORDS ? { limit: 'allRecords', records: allRecords } : null;
}

export const headerLine = (type: ImportFileType): string => IMPORT_HEADERS[type].join(',');

const IMPORT_SAMPLE_ROWS: Record<ImportFileType, readonly (readonly string[])[]> = {
  catalog_courses: [
    ['ZZ101', 'Học phần thử ZZ101', 'Test course ZZ101', '4', '30', '', '', ''],
    ['ZZ102', 'Học phần thử ZZ102', '', '3', '', '', '', ''],
  ],
  group_links: [
    ['Nhóm thử ZZ', 'ZZ101'],
    ['Nhóm thử ZZ', 'ZZ102'],
  ],
};

function sameRecord(record: readonly string[], expected: readonly string[]): boolean {
  return record.length === expected.length && expected.every((cell, index) => cell === record[index]);
}

export function hasSampleRows(text: string): boolean {
  const records = csvRecords(text);
  for (const header of records) {
    if (header.every((cell) => cell === '')) continue;
    const type = IMPORT_FILE_TYPES.find((type) => sameRecord(header, IMPORT_HEADERS[type]));
    if (!type) return false;
    for (const record of records) {
      if (IMPORT_SAMPLE_ROWS[type].some((sample) => sameRecord(record, sample))) return true;
    }
    return false;
  }
  return false;
}

function csvLine(cells: readonly string[]): string {
  return cells.map((cell) => /[",\r\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell).join(',');
}

export function templateHref(type: ImportFileType): string {
  const csv = [headerLine(type), ...IMPORT_SAMPLE_ROWS[type].map(csvLine), ''].join('\r\n');
  return `data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`;
}

export const templateName = (type: ImportFileType): string => `omnicourse-${type.replace('_', '-')}-template.csv`;
