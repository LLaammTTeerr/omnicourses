import { byField } from '../api.js';
import { ADMIN_ACCESS_ERROR_CODES, COMMON_ERROR_CODES, CURRICULUM_ADMIN_ERROR_CODES as ADMIN } from './error-codes.js';
import type { FieldError, FieldErrorValues, ImportRowError } from './api.js';
import { FIELD_RULES, IMPORT_ROW_RULES, PATTERN_FIELDS, readReference, type Failure, type FieldRule, type ImportRowRule, type PatternField } from './errors.js';
import type { AdminText } from './messages.js';
import type { Problem } from './write.js';

export interface ProblemView<F extends string = string> {
  code: string;
  tone: 'bad' | 'warn';
  text: string;
  items: string[];
  serverText: boolean;
  fields: Partial<Record<F, string[]>>;
  english?: string[];
  reload: boolean;
}

export type FieldLabels<F extends string> = Partial<Record<F, string>>;

const isFieldRule = (rule: string): rule is FieldRule => (FIELD_RULES as readonly string[]).includes(rule);
const isPatternField = (field: string): field is PatternField => (PATTERN_FIELDS as readonly string[]).includes(field);
const isImportRowRule = (rule: string): rule is ImportRowRule => (IMPORT_ROW_RULES as readonly string[]).includes(rule);

const VALUES_OF_IMPORT_RULE: Partial<Record<ImportRowRule, (keyof FieldErrorValues)[]>> = {
  csvHeader: ['allowed'],
  fieldCount: ['count', 'expected'],
  duplicateCourse: ['codes', 'record'],
  duplicateLink: ['codes', 'record'],
  unknownGroup: ['value'],
  notInCatalog: ['codes'],
};

export function wordedImportRowError(error: ImportRowError, m: AdminText): string | null {
  if (isImportRowRule(error.rule)) {
    if (VALUES_OF_IMPORT_RULE[error.rule]?.some((needed) => error.values[needed] === undefined)) return null;
    return m.importRules[error.rule](error.values);
  }
  return error.field === null ? null : wordedFieldError({ field: error.field, rule: error.rule, each: false, values: error.values, message: error.message }, m, error.field);
}

const VALUES_OF_RULE: Partial<Record<FieldRule, (keyof FieldErrorValues)[]>> = {
  min: ['min'],
  max: ['max'],
  storableInteger: ['max'],
  maxCodePoints: ['max'],
  arrayMaxSize: ['max'],
  isIn: ['allowed'],
  isCourseCode: ['value'],
  prerequisiteRepeated: ['codes'],
  prerequisiteOutsideCurriculum: ['codes'],
  optionCourseRepeated: ['codes'],
  optionCourseOutsideGroup: ['codes'],
  directlyAfterOutsideCurriculum: ['codes'],
  directlyAfterLoop: ['codes'],
  endsBeforeStart: ['value', 'against'],
  startsOutsideAcademicYear: ['value', 'academicYear'],
  toBeforeFrom: ['value', 'against'],
};

function wordedFieldError(error: FieldError, m: AdminText, label: string): string | null {
  if (!isFieldRule(error.rule)) return null;
  if (VALUES_OF_RULE[error.rule]?.some((needed) => error.values[needed] === undefined)) return null;
  const subject = error.each ? m.eachValueOf(label) : label;
  if (error.rule !== 'matches') return m.fieldRules[error.rule](subject, error.values, error.each);
  return isPatternField(error.field) ? m.patterns[error.field](subject) : null;
}

const wordedEmptyField = (m: AdminText, label: string): string => m.fieldRules.isNotEmpty(label, {}, false);

function fieldErrorView<F extends string>(errors: FieldError[], m: AdminText, fields: readonly F[], labels: FieldLabels<F>, emptyFields: readonly string[]): Omit<ProblemView<F>, 'tone' | 'reload'> {
  const found: Partial<Record<F, string[]>> = {};
  const items: string[] = [];
  const english: string[] = [];
  const saidEmpty = new Set<F>();
  for (const error of errors) {
    const field = fields.find((name) => name === error.field.split('.')[0]);
    const label = (field && labels[field]) ?? error.field;
    const empty = field !== undefined && emptyFields.includes(error.field);
    if (empty && saidEmpty.has(field)) continue;
    if (empty) saidEmpty.add(field);
    const worded = empty ? wordedEmptyField(m, label) : wordedFieldError(error, m, label);
    if (worded === null) english.push(error.message);
    const text = worded ?? error.message;
    if (field) (found[field] ??= []).push(text);
    else items.push(text);
  }
  return { code: COMMON_ERROR_CODES.validationFailed, text: m.problem.validation, items, fields: found, english, serverText: items.some((item) => english.includes(item)) };
}

function refusal<F extends string>(failure: Failure, m: AdminText, fields: readonly F[], labels: FieldLabels<F>, emptyFields: readonly string[]): Omit<ProblemView<F>, 'tone' | 'reload' | 'serverText'> & { serverText?: boolean } {
  switch (failure.kind) {
    case 'validation': {
      if (failure.fieldErrors) return fieldErrorView(failure.fieldErrors, m, fields, labels, emptyFields);
      const split = byField(failure.details, fields);
      return { code: COMMON_ERROR_CODES.validationFailed, text: m.problem.validation, items: split.other, fields: split.fields, serverText: true };
    }
    case 'file': {
      const worded = failure.errors.map((error) => wordedImportRowError(error, m));
      const items = failure.errors.map((error, i) => m.importRowError(error.record, error.field, worded[i] ?? error.message));
      const english = items.filter((_, i) => worded[i] === null);
      return { code: COMMON_ERROR_CODES.validationFailed, text: m.problem.file, items, fields: {}, english, serverText: english.length > 0 };
    }
    case 'review_changed':
      return { code: ADMIN.impactChanged, text: m.problem.reviewChanged, items: [], fields: {} };
    case 'too_large':
      return { code: COMMON_ERROR_CODES.payloadTooLarge, text: m.problem.tooLarge, items: [], fields: {} };
    case 'compressed':
      return { code: COMMON_ERROR_CODES.unsupportedContentEncoding, text: m.problem.compressed, items: [], fields: {} };
    case 'cycle':
      return { code: ADMIN.prerequisiteCycle, text: m.problem.cycle(failure.cycle), items: [], fields: {} };
    case 'permission':
      return { code: ADMIN_ACCESS_ERROR_CODES.permissionRequired, text: m.problem.permission(failure.permission && m.permissions[failure.permission]), items: [], fields: {} };
    case 'deletion_pending':
      return { code: ADMIN_ACCESS_ERROR_CODES.accountDeletionPending, text: m.problem.deletionPending, items: [], fields: {} };
    case 'not_found':
      return { code: COMMON_ERROR_CODES.notFound, text: m.problem.notFound, items: [], fields: {} };
    case 'conflict':
      return { code: failure.code, text: m.problem.conflict[failure.code], items: failure.references.map((text) => m.reference(readReference(text))), fields: {} };
    case 'impact':
      return { code: failure.changed ? ADMIN.impactChanged : ADMIN.impactConfirmationRequired, text: m.problem.impact, items: [], fields: {} };
    case 'refused':
      return { code: failure.code ?? `http_${failure.status}`, text: failure.status === 429 ? m.problem.rateLimited : m.problem.refused(failure.status), items: failure.details, fields: {}, serverText: true };
    case 'signed_out':
    case 'no_answer':
      return { code: failure.kind, text: m.problem.unknown, items: [], fields: {} };
  }
}

export const fieldInvalid = <F extends string>(problem: ProblemView<F> | null, field: F): 'true' | undefined => (problem?.fields[field] ? 'true' : undefined);

export function fieldDescription<F extends string>(problem: ProblemView<F> | null, prefix: string, field: F, hint?: string | false | null): string | undefined {
  return [hint, problem?.fields[field] && `${prefix}-${field}-error`].filter(Boolean).join(' ') || undefined;
}

export function describeProblem<F extends string = never>(problem: Problem, m: AdminText, fields?: readonly F[], labels?: FieldLabels<F>): ProblemView<F>;
export function describeProblem<F extends string = never>(problem: Problem | null, m: AdminText, fields?: readonly F[], labels?: FieldLabels<F>): ProblemView<F> | null;
export function describeProblem<F extends string = never>(problem: Problem | null, m: AdminText, fields: readonly F[] = [], labels: FieldLabels<F> = {}): ProblemView<F> | null {
  if (!problem) return null;
  if (problem.outcome === 'refused') return { serverText: false, ...refusal(problem.failure, m, fields, labels, problem.emptyFields ?? []), tone: 'bad', reload: false };
  if (problem.outcome === 'not_applied') return { code: 'not_applied', tone: 'warn', text: m.problem.notApplied, items: [], serverText: false, fields: {}, reload: false };
  return { code: 'unknown', tone: 'warn', text: m.problem.unknown, items: [], serverText: false, fields: {}, reload: true };
}
