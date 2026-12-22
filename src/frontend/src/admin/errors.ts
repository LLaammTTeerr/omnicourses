import { failureKind, type FailureKind, type HttpError } from '../api.js';
import type { AffectedCurriculum, FieldError, FieldErrorValues, ImportRowError } from './api.js';
import { ADMIN_ACCESS_ERROR_CODES, COMMON_ERROR_CODES, CURRICULUM_ADMIN_ERROR_CODES as ADMIN } from './error-codes.js';
import { PERMISSION_KINDS, type PermissionKind } from './grants.js';

const PAYLOAD_TOO_LARGE = 413;
const UNSUPPORTED_MEDIA_TYPE = 415;

type AdminErrorCode = (typeof ADMIN)[keyof typeof ADMIN];
const CODES_WITH_OWN_KIND = [ADMIN.prerequisiteCycle, ADMIN.impactConfirmationRequired, ADMIN.impactChanged] as const;
export type ConflictCode = Exclude<AdminErrorCode, (typeof CODES_WITH_OWN_KIND)[number]>;
const CONFLICT_CODES = Object.values(ADMIN).filter((code): code is ConflictCode => !(CODES_WITH_OWN_KIND as readonly string[]).includes(code));

export const FIELD_RULES = [
  'isString',
  'isNotEmpty',
  'maxCodePoints',
  'noNullCharacter',
  'isInt',
  'min',
  'max',
  'storableInteger',
  'isIn',
  'isArray',
  'arrayMaxSize',
  'arrayNotEmpty',
  'arrayUnique',
  'matches',
  'isUrl',
  'isCalendarDate',
  'whitelistValidation',
  'isUuid',
  'isCourseCode',
  'prerequisiteRepeated',
  'prerequisiteOutsideCurriculum',
  'optionCourseRepeated',
  'optionCourseOutsideGroup',
  'directlyAfterItself',
  'directlyAfterOutsideCurriculum',
  'directlyAfterLoop',
  'minimumOnCompulsoryGroup',
  'fixedTotalOnElectiveGroup',
  'endsBeforeStart',
  'startsOutsideAcademicYear',
  'toBeforeFrom',
] as const;
export type FieldRule = (typeof FIELD_RULES)[number];
export const IMPORT_ROW_RULES = [
  'csvHeader',
  'csvClosingQuote',
  'csvOpeningQuote',
  'csvQuoteNotClosed',
  'csvMalformed',
  'fieldCount',
  'duplicateCourse',
  'duplicateLink',
  'unknownGroup',
  'notInCatalog',
] as const;
export type ImportRowRule = (typeof IMPORT_ROW_RULES)[number];
export type WordedRule = Exclude<FieldRule, 'matches'>;
export const PATTERN_FIELDS = ['code', 'sourceUrl'] as const;
export type PatternField = (typeof PATTERN_FIELDS)[number];

export type Failure =
  | { kind: 'signed_out' }
  | { kind: 'validation'; details: string[]; fieldErrors?: FieldError[] }
  | { kind: 'file'; details: string[]; errors: ImportRowError[] }
  | { kind: 'review_changed' }
  | { kind: 'too_large' }
  | { kind: 'compressed' }
  | { kind: 'cycle'; cycle: string[] }
  | { kind: 'permission'; permission: PermissionKind | null }
  | { kind: 'deletion_pending' }
  | { kind: 'not_found' }
  | { kind: 'conflict'; code: ConflictCode; references: string[] }
  | { kind: 'impact'; changed: boolean; affected: AffectedCurriculum[]; reviewVersion: string }
  | { kind: 'refused'; status: number; code: string | null; details: string[] }
  | { kind: 'no_answer' };

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);

function affected(value: unknown): AffectedCurriculum[] | null {
  if (!Array.isArray(value)) return null;
  const rows: AffectedCurriculum[] = [];
  for (const item of value as Partial<AffectedCurriculum>[]) {
    if (typeof item?.curriculumId !== 'string' || typeof item.curriculumCode !== 'string' || typeof item.programCode !== 'string' || typeof item.cohortYear !== 'number') return null;
    rows.push({ curriculumId: item.curriculumId, curriculumCode: item.curriculumCode, programCode: item.programCode, cohortYear: item.cohortYear });
  }
  return rows;
}

function rowErrors(value: unknown[]): ImportRowError[] {
  return value
    .filter((item): item is ImportRowError => typeof (item as ImportRowError)?.record === 'number' && typeof (item as ImportRowError).message === 'string')
    .map((item) => ({
      record: item.record,
      field: typeof item.field === 'string' ? item.field : null,
      rule: typeof item.rule === 'string' ? item.rule : '',
      values: ruleValues(item.values),
      message: item.message,
    }));
}

const isValue = (item: unknown): item is string | number => typeof item === 'string' || typeof item === 'number';

function ruleValues(value: unknown): FieldErrorValues {
  const { min, max, allowed, value: sent, against, codes, academicYear, record, count, expected } = (value ?? {}) as Record<string, unknown>;
  return {
    ...(typeof min === 'number' && { min }),
    ...(typeof max === 'number' && { max }),
    ...(Array.isArray(allowed) && { allowed: allowed.filter(isValue) }),
    ...(typeof sent === 'string' && { value: sent }),
    ...(typeof against === 'string' && { against }),
    ...(Array.isArray(codes) && { codes: codes.filter((code): code is string => typeof code === 'string') }),
    ...(typeof academicYear === 'number' && { academicYear }),
    ...(typeof record === 'number' && { record }),
    ...(typeof count === 'number' && { count }),
    ...(typeof expected === 'number' && { expected }),
  };
}

function fieldErrors(value: unknown): FieldError[] {
  if (!Array.isArray(value)) return [];
  return (value as Partial<FieldError>[])
    .filter((item) => typeof item?.field === 'string' && typeof item.rule === 'string' && typeof item.message === 'string')
    .map((item) => ({ field: item.field!, rule: item.rule!, each: item.each === true, values: ruleValues(item.values), message: item.message! }));
}

function validation(details: string[], body: Readonly<Record<string, unknown>>): Failure {
  const listed = fieldErrors(body.fieldErrors);
  return listed.length ? { kind: 'validation', details, fieldErrors: listed } : { kind: 'validation', details };
}

type RefusalBody = Readonly<Record<string, unknown>>;
type RefusalReader = (body: RefusalBody, details: string[]) => Failure | null;

const readRefusedValues: RefusalReader = (body, details) => (Array.isArray(body.errors) ? { kind: 'file', details, errors: rowErrors(body.errors) } : validation(details, body));

const readPermission: RefusalReader = ({ permission }) => ({ kind: 'permission', permission: PERMISSION_KINDS.find((kind) => kind === permission) ?? null });

function readImpact({ affectedCurricula, reviewVersion }: RefusalBody, changed: boolean): Failure | null {
  const rows = affected(affectedCurricula);
  return rows && typeof reviewVersion === 'string' ? { kind: 'impact', changed, affected: rows, reviewVersion } : null;
}

const READER_OF_CODE = new Map<string | null, RefusalReader>([
  [COMMON_ERROR_CODES.validationFailed, readRefusedValues],
  [ADMIN.prerequisiteCycle, (body) => ({ kind: 'cycle', cycle: strings(body.cycle) })],
  [ADMIN_ACCESS_ERROR_CODES.permissionRequired, readPermission],
  [ADMIN_ACCESS_ERROR_CODES.accountDeletionPending, () => ({ kind: 'deletion_pending' })],
  [ADMIN.impactConfirmationRequired, (body) => readImpact(body, false)],
  [ADMIN.impactChanged, (body) => readImpact(body, true) ?? { kind: 'review_changed' }],
]);

const isConflict = (code: string | null): code is ConflictCode => (CONFLICT_CODES as readonly (string | null)[]).includes(code);

function readPlainRefusal({ status, code, details }: HttpError, body: RefusalBody, kind: FailureKind): Failure {
  if (status === PAYLOAD_TOO_LARGE) return { kind: 'too_large' };
  if (status === UNSUPPORTED_MEDIA_TYPE || code === COMMON_ERROR_CODES.unsupportedContentEncoding) return { kind: 'compressed' };
  if (isConflict(code)) return { kind: 'conflict', code, references: strings(body.references) };
  if (code === COMMON_ERROR_CODES.notFound || (kind === 'not_found' && code === null)) return { kind: 'not_found' };
  if (kind === 'invalid' && code === null) return { kind: 'validation', details };
  return { kind: 'refused', status, code, details };
}

export function readFailure(error: unknown): Failure {
  const kind = failureKind(error);
  if (kind === 'unauthorized') return { kind: 'signed_out' };
  if (kind === 'server_error' || kind === 'timed_out' || kind === 'unreachable') return { kind: 'no_answer' };
  const refusal = error as HttpError;
  const body = refusal.body ?? {};
  return READER_OF_CODE.get(refusal.code)?.(body, refusal.details) ?? readPlainRefusal(refusal, body, kind);
}

export type Reference =
  | { kind: 'requires'; course: string; needs: string }
  | { kind: 'own_prerequisites'; course: string }
  | { kind: 'own_terms'; course: string }
  | { kind: 'own_registration_rules'; course: string }
  | { kind: 'group_option'; course: string }
  | { kind: 'followed_by'; course: string; after: string }
  | { kind: 'internship'; course: string }
  | { kind: 'links'; course: string }
  | { kind: 'linked_in'; curriculum: string }
  | { kind: 'count'; what: 'prerequisite_lists' | 'required_by' | 'offering_terms' | 'transcript_rows' | 'plans' | 'registration_rules' | 'group_options' | 'followed_by'; count: number }
  | { kind: 'group_plans'; count: number | null }
  | { kind: 'group_overflows'; count: number | null }
  | { kind: 'group_combined_minimums'; count: number | null }
  | { kind: 'counting_rule'; course: string }
  | { kind: 'other'; text: string };

type CountedUse = Extract<Reference, { kind: 'count' }>['what'];
type FoundWords = [first: string, second: string];
type ReferenceSentence = [sentence: RegExp, read: (...words: FoundWords) => Reference];

const USE_OF_SENTENCE: Record<string, CountedUse> = {
  'curricula record its prerequisites': 'prerequisite_lists',
  'courses require it': 'required_by',
  'offering-term rows name it': 'offering_terms',
  'transcript rows name it': 'transcript_rows',
  'saved plans place it': 'plans',
  'registration-rule rows name it': 'registration_rules',
  'group-option rows name it': 'group_options',
  'registration rules place a course right after it': 'followed_by',
};

const optionalCount = (digits: string | undefined): number | null => (digits === undefined ? null : Number(digits));

const REFERENCE_SENTENCES: ReferenceSentence[] = [
  [/^(\S+) requires (\S+)$/, (course, needs) => ({ kind: 'requires', course, needs })],
  [/^prerequisites of (\S+) are recorded$/, (course) => ({ kind: 'own_prerequisites', course })],
  [/^offering terms of (\S+) are recorded$/, (course) => ({ kind: 'own_terms', course })],
  [/^registration rules of (\S+) are recorded$/, (course) => ({ kind: 'own_registration_rules', course })],
  [/^an option of the group names (\S+)$/, (course) => ({ kind: 'group_option', course })],
  [/^(\S+) is registered right after (\S+)$/, (course, after) => ({ kind: 'followed_by', course, after })],
  [/^(\S+) is the internship$/, (course) => ({ kind: 'internship', course })],
  [/^links (\S+)$/, (course) => ({ kind: 'links', course })],
  [/^linked in (.+)$/, (curriculum) => ({ kind: 'linked_in', curriculum })],
  [/^(?:(\d+) )?saved plans use it$/, (digits) => ({ kind: 'group_plans', count: optionalCount(digits) })],
  [/^(?:(\d+) )?overflow rules name it$/, (digits) => ({ kind: 'group_overflows', count: optionalCount(digits) })],
  [/^(?:(\d+) )?combined-minimum rules name it$/, (digits) => ({ kind: 'group_combined_minimums', count: optionalCount(digits) })],
  [/^counting_rule:(\S+)$/, (course) => ({ kind: 'counting_rule', course })],
  ...Object.entries(USE_OF_SENTENCE).map(([sentence, what]): ReferenceSentence => [new RegExp(`^(\\d+) ${sentence}$`), (digits) => ({ kind: 'count', what, count: Number(digits) })]),
];

export function readReference(text: string): Reference {
  for (const [sentence, read] of REFERENCE_SENTENCES) {
    const match = sentence.exec(text);
    if (match) return read(...(match.slice(1) as FoundWords));
  }
  return { kind: 'other', text };
}
