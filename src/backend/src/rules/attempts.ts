import { byText, groupBy } from '../common/collections.js';
import { compareTerms, type Term } from '../terms/term.js';
import type { TranscriptEntry } from '../transcript/transcript-entry.js';
import { isPassingGrade, toTenths } from './grades.js';
import type { TranscriptCourseStatus } from './types.js';

export function isCompleted(entry: TranscriptEntry): boolean {
  return entry.result !== 'in_progress';
}

export function attemptPasses(entry: TranscriptEntry): boolean {
  switch (entry.result) {
    case 'exempt':
    case 'pass':
      return true;
    case 'graded':
      return entry.grade !== null && isPassingGrade(entry.grade);
    default:
      return false;
  }
}

const UNGRADED_PASS_SEVERITY = 1000;
const FAILED_GRADE_OFFSET = 1000;
const UNGRADED_FAIL_SEVERITY = -2000;

function severity(entry: TranscriptEntry): number {
  if (!attemptPasses(entry)) return entry.result === 'graded' && entry.grade !== null ? toTenths(entry.grade) - FAILED_GRADE_OFFSET : UNGRADED_FAIL_SEVERITY;
  return entry.result === 'graded' && entry.grade !== null ? toTenths(entry.grade) : UNGRADED_PASS_SEVERITY;
}

export interface CourseRecord {
  code: string;
  name: string;
  attempts: TranscriptEntry[];
  official: TranscriptEntry | null;
  passed: boolean;
  inProgress: boolean;
  sameTermAttempts: boolean;
}

const sameTerm = (a: Term, b: Term) => compareTerms(a, b) === 0;

const exemptFirst = (a: TranscriptEntry, b: TranscriptEntry): number => Number(b.result === 'exempt') - Number(a.result === 'exempt');

const countedLast = (a: TranscriptEntry, b: TranscriptEntry): number =>
  compareTerms(a.term, b.term) || severity(b) - severity(a) || b.credits - a.credits || exemptFirst(a, b) || byText(a.courseName, b.courseName);

export function courseRecords(entries: readonly TranscriptEntry[]): Map<string, CourseRecord> {
  const byCode = groupBy(entries, (entry) => entry.courseCode);
  const records = new Map<string, CourseRecord>();
  for (const [code, list] of [...byCode].sort(([a], [b]) => byText(a, b))) {
    records.set(code, resolve(code, list));
  }
  return records;
}

export function resolve(code: string, entries: readonly TranscriptEntry[]): CourseRecord {
  const attempts = [...entries].sort(countedLast);
  const completed = attempts.filter(isCompleted);
  const official = completed.at(-1) ?? null;
  const sameTermAttempts = official !== null && completed.filter((a) => sameTerm(a.term, official.term)).length > 1;
  const inProgress = attempts.some((a) => a.result === 'in_progress' && (official === null || compareTerms(a.term, official.term) > 0));
  return {
    code,
    name: attempts.at(-1)!.courseName,
    attempts,
    official,
    passed: official !== null && attemptPasses(official),
    inProgress,
    sameTermAttempts,
  };
}

export function oneRowPerCourse(rows: readonly TranscriptEntry[]): TranscriptEntry[] {
  return [...groupBy(rows, (e) => e.courseCode)].map(([code, courseRows]) => {
    const { official, attempts } = resolve(code, courseRows);
    return official ?? attempts.at(-1)!;
  });
}

export const takenOrTaking = (record: CourseRecord | null | undefined): boolean => record?.passed === true || record?.inProgress === true;

export function courseStatus(record: CourseRecord): TranscriptCourseStatus {
  if (record.passed) return 'passed';
  if (record.inProgress) return 'in_progress';
  return 'failed';
}

function recordWithin(record: CourseRecord, keeps: (attempt: TranscriptEntry) => boolean): CourseRecord | null {
  const attempts = record.attempts.filter(keeps);
  return attempts.length ? resolve(record.code, attempts) : null;
}

export function recordAsOf(record: CourseRecord, term: Term): CourseRecord | null {
  return recordWithin(record, (a) => compareTerms(a.term, term) <= 0);
}

export function recordBefore(record: CourseRecord, term: Term): CourseRecord | null {
  return recordWithin(record, (a) => compareTerms(a.term, term) < 0);
}
