import { COURSE_CODE_PATTERN } from '../course-code.js';
import { TRANSCRIPT_RESULTS, type Term, type TranscriptResult } from './api.js';
import { courseProblems, isTranscriptYear, normalizeCode, parseCredits, parseGrade, type DraftRow, type Problem } from './rows.js';

export type PastedRow = Omit<DraftRow, 'key' | 'result'> & { result: TranscriptResult };

export type PasteReason = 'columns' | Problem;

export interface PasteLineError {
  line: number;
  text: string;
  reason: PasteReason;
}

export interface PasteParseResult {
  rows: PastedRow[];
  errors: PasteLineError[];
}

const HEADER_CELL_PATTERN = /^(?:mã(?:\s*(?:mh|môn(?:\s*học)?|hp|học\s*phần))?|course(?:\s*(?:code|name|title))?|code|tín\s*chỉ|credits?)$/iu;

const TOKENS_OF_RESULT: Readonly<Record<TranscriptResult, readonly string[]>> = {
  graded: ['GRADED', 'CÓ ĐIỂM'],
  exempt: ['M', 'MIỄN', 'EXEMPT'],
  pass: ['Đ', 'ĐẠT', 'PASS', 'P'],
  fail: ['KĐ', 'KHÔNG ĐẠT', 'RỚT', 'FAIL', 'F'],
  in_progress: ['ĐANG HỌC', 'IN_PROGRESS', 'IN PROGRESS', 'IP', '--'],
};
const NUMERIC_LIKE_PATTERN = /^[+-]?\d+(?:[.,]\d+)?$/;

function resultNamed(raw: string): TranscriptResult | undefined {
  const token = raw.normalize('NFC').trim().replace(/\s+/g, ' ').toUpperCase();
  return TRANSCRIPT_RESULTS.find((result) => TOKENS_OF_RESULT[result].includes(token));
}

type CellDelimiter = '\t' | '|' | ';' | null;

const OPENING_PIPE = /^\|/;
const CLOSING_PIPE = /\|$/;

const occurrences = (line: string, character: string): number => line.split(character).length - 1;

const MIN_ROW_CELLS = 5;
const MAX_CELLS_AFTER_TERM = 5;

function detectTextDelimiter(line: string): CellDelimiter {
  const pipes = occurrences(line, '|');
  const semicolons = occurrences(line, ';');
  if (pipes === 0 && semicolons === 0) return null;
  return pipes >= semicolons ? '|' : ';';
}

function isTableLine(line: string, delimiter: CellDelimiter): boolean {
  return delimiter !== null && splitCells(line, delimiter).length >= MIN_ROW_CELLS;
}

function pasteDelimiter(lines: readonly string[]): CellDelimiter {
  const filled = lines.filter((line) => line.trim() !== '');
  if (filled.some((line) => isTableLine(line, '\t'))) return '\t';
  const found = filled.map(detectTextDelimiter);
  return found.find((delimiter, i) => isTableLine(filled[i]!, delimiter)) ?? found.find((delimiter) => delimiter !== null) ?? null;
}

function splitCells(line: string, delimiter: CellDelimiter): string[] {
  if (delimiter === null) return [line];
  if (delimiter !== '|') return line.split(delimiter);
  return line.trim().replace(OPENING_PIPE, '').replace(CLOSING_PIPE, '').split('|');
}

const TERM_SPELLINGS = [
  /^(?<year>\d{4})\s*[-/]\s*(?<number>[123])$/,
  /^(?<year>\d{4})\s*[-/]\s*(?<nextYear>\d{4})\s*(?:[-/]\s*(?:HK|HỌC\s*KỲ|TERM)?\s*|\s+(?:HK|HỌC\s*KỲ|TERM)\s*)(?<number>[123])$/iu,
  /^(?:HK|HỌC\s*KỲ|TERM)\s*(?<number>[123])\s*[,/-]?\s*\(?(?<year>\d{4})(?:\s*[-/]\s*(?<nextYear>\d{4}))?\)?$/iu,
  /^(?<year>\d{4})\s+(?:HK|HỌC\s*KỲ|TERM)\s*(?<number>[123])$/iu,
];
const YEAR_SPELLING = /^(?<year>\d{4})(?:[-/](?<nextYear>\d{4}))?$/;
const TERM_NUMBER_SPELLING = /^(?:HK|HỌC\s*KỲ|TERM)?\s*(?<number>[123])$/iu;

type Spelled = { year?: string; nextYear?: string; number?: string } | undefined;

const withPlainDashes = (raw: string): string => raw.normalize('NFC').trim().replace(/[–—]/g, '-');

function spelledTerm(yearParts: Spelled, numberParts: Spelled): Term | null {
  if (!yearParts || !numberParts) return null;
  const year = Number(yearParts.year);
  const spansOneYear = yearParts.nextYear === undefined || Number(yearParts.nextYear) === year + 1;
  return spansOneYear && isTranscriptYear(year) ? { year, number: Number(numberParts.number) as Term['number'] } : null;
}

export function parseTermCell(raw: string): Term | null {
  const text = withPlainDashes(raw).replace(/\s+/g, ' ');
  const parts = TERM_SPELLINGS.map((spelling) => spelling.exec(text)?.groups).find((groups) => groups !== undefined);
  return spelledTerm(parts, parts);
}

function parseSeparateTerm(yearRaw: string, termRaw: string): Term | null {
  const year = YEAR_SPELLING.exec(withPlainDashes(yearRaw).replace(/\s+/g, ''));
  const number = TERM_NUMBER_SPELLING.exec(termRaw.normalize('NFC').trim());
  return spelledTerm(year?.groups, number?.groups);
}

type Outcome = { ok: true; result: TranscriptResult; grade: string } | { ok: false; reason: 'result' | 'grade' };

function graded(gradeRaw: string): Outcome {
  const grade = parseGrade(gradeRaw);
  return grade === null ? { ok: false, reason: 'grade' } : { ok: true, result: 'graded', grade: grade.toFixed(1) };
}

function parseSingleResultOrGrade(raw: string): Outcome {
  if (NUMERIC_LIKE_PATTERN.test(raw.trim())) return graded(raw);
  const result = resultNamed(raw);
  return result && result !== 'graded' ? { ok: true, result, grade: '' } : { ok: false, reason: 'result' };
}

function parseSeparateResultAndGrade(resultRaw: string, gradeRaw: string): Outcome {
  if (gradeRaw.trim() === '' && NUMERIC_LIKE_PATTERN.test(resultRaw.trim())) return graded(resultRaw);
  const noGrade = ['', '--'].includes(gradeRaw.trim());
  const result = resultRaw.trim() === '' && !noGrade ? 'graded' : resultNamed(resultRaw);
  if (!result) return { ok: false, reason: 'result' };
  if (result === 'graded') return graded(gradeRaw);
  return noGrade ? { ok: true, result, grade: '' } : { ok: false, reason: 'grade' };
}

type LineOutcome = { ok: true; row: PastedRow } | { ok: false; reason: PasteReason };

function buildRow(term: Term | null, codeRaw: string, nameRaw: string, creditsRaw: string, outcome: Outcome): LineOutcome {
  if (!term) return { ok: false, reason: 'term' };
  const course = { courseCode: normalizeCode(codeRaw), courseName: nameRaw.normalize('NFC').trim(), credits: String(parseCredits(creditsRaw) ?? '') };
  const [problem] = courseProblems(course);
  if (problem) return { ok: false, reason: problem };
  if (!outcome.ok) return outcome;
  return { ok: true, row: { ...term, ...course, result: outcome.result, grade: outcome.grade } };
}

function parseCells(cells: readonly string[]): LineOutcome {
  if (cells.length < MIN_ROW_CELLS) return { ok: false, reason: 'columns' };
  const termInOneCell = parseTermCell(cells[0]!);
  const termCells = termInOneCell || cells.length === MIN_ROW_CELLS ? 1 : 2;
  const afterTerm = cells.slice(termCells);
  if (afterTerm.slice(MAX_CELLS_AFTER_TERM).some((cell) => cell.trim() !== '')) return { ok: false, reason: 'columns' };
  const term = termCells === 1 ? termInOneCell : parseSeparateTerm(cells[0]!, cells[1]!);
  const [code, name, credits, result, grade] = afterTerm as [string, string, string, string, string?];
  return buildRow(term, code, name, credits, grade === undefined ? parseSingleResultOrGrade(result) : parseSeparateResultAndGrade(result, grade));
}

function hasValidTermPrefix(cells: readonly string[]): boolean {
  if (cells.length >= MIN_ROW_CELLS && parseTermCell(cells[0]!) !== null) return true;
  return cells.length > MIN_ROW_CELLS && parseSeparateTerm(cells[0]!, cells[1]!) !== null;
}

function hasDataCell(cells: readonly string[]): boolean {
  if (/^\d/.test(cells[0]?.trim() ?? '')) return true;
  for (const raw of cells) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (parseCredits(trimmed) !== null || parseGrade(trimmed) !== null) return true;
    const code = normalizeCode(trimmed);
    if (COURSE_CODE_PATTERN.test(code) && /[A-Z]/.test(code) && /\d/.test(code)) return true;
  }
  return false;
}

const COURSE_NAME_COLUMNS_BY_CELL_COUNT: Readonly<Record<number, readonly number[]>> = { 5: [2], 6: [2, 3], 7: [3] };

const isHeaderCell = (raw: string): boolean => HEADER_CELL_PATTERN.test(raw.normalize('NFC').trim());

function isHeaderLine(cells: readonly string[]): boolean {
  if (cells.length < 2) return false;
  if (hasValidTermPrefix(cells) || hasDataCell(cells)) return false;
  const courseNameColumns = COURSE_NAME_COLUMNS_BY_CELL_COUNT[cells.length] ?? [];
  return cells.some((cell, column) => !courseNameColumns.includes(column) && isHeaderCell(cell));
}

export function parseTranscriptPaste(raw: string): PasteParseResult {
  const rows: PastedRow[] = [];
  const errors: PasteLineError[] = [];
  const lines = raw.split(/\r?\n/);
  const firstIndex = lines.findIndex((line) => line.trim() !== '');
  const delimiter = pasteDelimiter(lines);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (line.trim() === '') continue;
    const cells = splitCells(line, delimiter);
    if (i === firstIndex && isHeaderLine(cells)) continue;
    const parsed = parseCells(cells);
    if (parsed.ok) rows.push(parsed.row);
    else errors.push({ line: i + 1, text: line, reason: parsed.reason });
  }

  return { rows, errors };
}
