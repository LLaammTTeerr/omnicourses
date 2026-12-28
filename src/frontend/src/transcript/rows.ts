import { codePoints } from '../api.js';
import { COURSE_CODE_PATTERN } from '../course-code.js';
import { academicYearOf, vietnamDate } from '../terms.js';
import { TERM_NUMBERS, TRANSCRIPT_RESULTS, type Term, type TranscriptResult, type TranscriptRow } from './api.js';

export const MAX_ROWS = 300;
export const MAX_CREDITS = 30;
export const MAX_NAME_LENGTH = 255;
export const MIN_YEAR = 2000;
export const MAX_YEAR = 2100;
export const MAX_GRADE = 10;
const YEAR_CHOICES_BACK = 10;

export interface DraftRow {
  key: number;
  year: number;
  number: Term['number'];
  courseCode: string;
  courseName: string;
  credits: string;
  result: TranscriptResult | '';
  grade: string;
}

export type Problem = 'term' | 'courseCode' | 'courseName' | 'credits' | 'result' | 'grade';

export const normalizeCode = (code: string): string => code.trim().toUpperCase();

export function parseCredits(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,2}$/.test(trimmed)) return null;
  const credits = Number(trimmed);
  return credits <= MAX_CREDITS ? credits : null;
}

export function parseGrade(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,2}(?:[.,]\d)?$/.test(trimmed)) return null;
  const grade = Number(trimmed.replace(',', '.'));
  return grade <= MAX_GRADE ? grade : null;
}

export const creditsOf = (rows: readonly Pick<DraftRow, 'credits'>[]): number => rows.reduce((sum, { credits }) => sum + (parseCredits(credits) ?? 0), 0);

export const isTranscriptYear = (year: number): boolean => Number.isInteger(year) && year >= MIN_YEAR && year <= MAX_YEAR;

export function courseProblems(row: Pick<DraftRow, 'courseCode' | 'courseName' | 'credits'>): Problem[] {
  const found: Problem[] = [];
  if (!COURSE_CODE_PATTERN.test(normalizeCode(row.courseCode))) found.push('courseCode');
  const name = row.courseName.trim();
  if (name.length === 0 || codePoints(name) > MAX_NAME_LENGTH) found.push('courseName');
  if (parseCredits(row.credits) === null) found.push('credits');
  return found;
}

export function problems(row: DraftRow): Problem[] {
  const found: Problem[] = [];
  if (!isTranscriptYear(row.year) || !TERM_NUMBERS.includes(row.number)) found.push('term');
  found.push(...courseProblems(row));
  if (!(TRANSCRIPT_RESULTS as readonly string[]).includes(row.result)) found.push('result');
  else if (row.result === 'graded' && parseGrade(row.grade) === null) found.push('grade');
  return found;
}

export function toRow(row: DraftRow): TranscriptRow {
  const result = row.result as TranscriptResult;
  return {
    courseCode: normalizeCode(row.courseCode),
    courseName: row.courseName.trim(),
    credits: parseCredits(row.credits)!,
    result,
    grade: result === 'graded' ? parseGrade(row.grade) : null,
    term: { year: row.year, number: row.number },
  };
}

export function fromRow(row: TranscriptRow, key: number): DraftRow {
  return {
    key,
    year: row.term.year,
    number: row.term.number,
    courseCode: row.courseCode,
    courseName: row.courseName,
    credits: String(row.credits),
    result: row.result,
    grade: row.grade === null || row.grade === undefined ? '' : row.grade.toFixed(1),
  };
}

export function blankRow(key: number, rows: readonly DraftRow[], today = new Date()): DraftRow {
  const last = rows.at(-1);
  const year = last?.year ?? academicYearOf(vietnamDate(today));
  return { key, year, number: last?.number ?? 1, courseCode: '', courseName: '', credits: '', result: '', grade: '' };
}

export function yearChoices(rows: readonly DraftRow[], today = new Date()): number[] {
  const now = Number(vietnamDate(today).slice(0, 4));
  const years = new Set<number>();
  for (let year = now - YEAR_CHOICES_BACK; year <= now + 1; year++) years.add(year);
  for (const row of rows) if (Number.isInteger(row.year)) years.add(row.year);
  return [...years].filter((year) => year >= MIN_YEAR && year <= MAX_YEAR).sort((a, b) => a - b);
}

export interface TranscriptDiff {
  added: number;
  changed: number;
  removed: number;
}

export interface RowChanges {
  added: ReadonlySet<number>;
  changedFrom: ReadonlyMap<number, DraftRow>;
  removed: number;
}

export function canonicalRowSignature(row: DraftRow): string {
  const credits = parseCredits(row.credits);
  const grade = row.result === 'graded' ? parseGrade(row.grade) : null;
  return JSON.stringify([
    row.year,
    row.number,
    normalizeCode(row.courseCode),
    row.courseName.trim(),
    credits === null ? row.credits.trim() : String(credits),
    row.result,
    row.result === 'graded' ? (grade === null ? row.grade.trim() : grade.toFixed(1)) : '',
  ]);
}

export function rowChanges(baseline: readonly DraftRow[], current: readonly DraftRow[]): RowChanges {
  const signatures = new Map([...baseline, ...current].map((row) => [row, canonicalRowSignature(row)]));
  const saved = [...baseline];
  let drafts = [...current];
  const changedFrom = new Map<number, DraftRow>();

  function pairOff(matches: (saved: DraftRow, draft: DraftRow) => boolean, onPair?: (saved: DraftRow, draft: DraftRow) => void): void {
    drafts = drafts.filter((draft) => {
      const at = saved.findIndex((row) => matches(row, draft));
      if (at < 0) return true;
      const [match] = saved.splice(at, 1);
      onPair?.(match!, draft);
      return false;
    });
  }

  const sameKey = (s: DraftRow, d: DraftRow) => s.key === d.key;
  const sameContent = (s: DraftRow, d: DraftRow) => signatures.get(s) === signatures.get(d);
  const sameCourse = (s: DraftRow, d: DraftRow) => normalizeCode(d.courseCode) !== '' && normalizeCode(s.courseCode) === normalizeCode(d.courseCode);
  const sameTerm = (s: DraftRow, d: DraftRow) => s.year === d.year && s.number === d.number;
  const asChanged = (s: DraftRow, d: DraftRow) => void changedFrom.set(d.key, s);

  pairOff((s, d) => sameKey(s, d) && sameContent(s, d));
  pairOff(sameContent);
  pairOff((s, d) => sameCourse(s, d) && sameTerm(s, d), asChanged);
  pairOff(sameKey, asChanged);
  pairOff(sameCourse, asChanged);
  return { added: new Set(drafts.map((row) => row.key)), changedFrom, removed: saved.length };
}

export const countChanges = ({ added, changedFrom, removed }: RowChanges): TranscriptDiff => ({ added: added.size, changed: changedFrom.size, removed });

export const diffRows = (baseline: readonly DraftRow[], current: readonly DraftRow[]): TranscriptDiff => countChanges(rowChanges(baseline, current));

export function groupedBy<K, T>(items: readonly T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}
