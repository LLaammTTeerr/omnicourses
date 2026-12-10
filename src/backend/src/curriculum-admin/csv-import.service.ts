import { HttpException, Injectable, Logger } from '@nestjs/common';
import { EntityManager, In } from 'typeorm';
import { conflict } from '../common/api-errors.js';
import { fieldErrorsOf, validateStrict } from '../common/api-requests.js';
import { logFailure } from '../common/failure-kind.js';
import { Course } from '../curriculum/course.entity.js';
import { CURRICULUM_ADMIN_ERROR_CODES } from './admin-error-codes.js';
import { AffectedCurriculumDto, columnError, importRejected, ImportRowErrorDto, rowError } from './admin-errors.js';
import type { ImportColumnRule, ImportRowRule } from './import-row-rules.js';
import { catalogHas, cohortIn, noCatalogCourse, parseCourseCode } from './admin-lookups.js';
import { AdminWriteService } from '../admin-access/admin-write.service.js';
import { CatalogAdminService, type CourseChange, courseChange, type CourseValues, courseValuesInOrder, newCourseValues, reviewHash } from './catalog-admin.service.js';
import { CATALOG_COLUMNS, CATALOG_COURSES_HEADER, type CatalogColumn, type CsvFile, type CsvRow, GROUP_LINKS_HEADER, type GroupLinkColumn, readCsv } from './csv-file.js';
import {
  CATALOG_FILE,
  CatalogImportPreviewDto,
  GROUP_LINKS_FILE,
  GroupLinkImportPreviewDto,
  ImportConfirmRequestDto,
  ImportPreviewRequestDto,
  ImportResultDto,
  ImportSummaryDto,
} from './csv-import.dto.js';
import { COURSE_FIELDS, type CourseField, CreateCourseDto, wholeNumberOrText } from './catalog-admin.dto.js';
import { CurriculumAdminService } from './curriculum-admin.service.js';
import type { Need } from '../admin-access/grants.js';

const IMPORT_VALIDATION_REVISION = 'f12-structural-1';

const CATALOG: Need = { permission: 'catalog_maintainer' };

type RowError = ImportRowErrorDto & { reference?: true };

type Action = 'insert' | 'update' | 'no_op';

interface CatalogPlanRow {
  record: number;
  code: string;
  values: CourseValues;
  action: Action;
  current: Course | null;
  change: CourseChange | null;
  affected: AffectedCurriculumDto[];
  impactVersion: string | null;
}

interface LinkPlanRow {
  record: number;
  groupName: string;
  groupId: string;
  code: string;
  action: 'insert' | 'no_op';
}

interface Plan<Row> {
  rows: Row[];
  errors: RowError[];
  reviewVersion: string | null;
}

interface CheckedLink {
  record: number;
  groupName: string;
  code: string;
}

interface CohortLinks {
  groupIdOf: Map<string, string>;
  linked: Set<string>;
}

interface ImportFlow<C extends string, Row extends { action: Action }> {
  need: Need;
  header: readonly C[];
  inScope: (em: EntityManager) => Promise<unknown>;
  plan: (em: EntityManager, file: CsvFile<C>) => Promise<Plan<Row>>;
  save: (em: EntityManager, row: Row) => Promise<void>;
}
export async function checkCatalogRow(row: CsvRow<CatalogColumn>): Promise<{ code: string | null; values: CourseValues | null; errors: RowError[] }> {
  const code = parseCourseCode(row.values.code);
  const checked = await validateStrict(CreateCourseDto, catalogBody(row.values));
  const errors: RowError[] = [
    ...(code.error !== null ? [rowError(row.record, 'code', 'isCourseCode', code.error, { value: row.values.code })] : []),
    ...fieldErrorsOf(checked.errors ?? []).map((failed) => columnError(row.record, columnOf(failed.field), failed, withoutField(failed.message, failed.field))),
  ];
  return { code: code.code, values: errors.length || !checked.value ? null : withBlankPeriodsKept(checked.value), errors };
}

function catalogBody(cell: Record<CatalogColumn, string>): Record<'code' | CourseField, unknown> {
  const count = (text: string) => (text === '' ? undefined : wholeNumberOrText(text));
  const period = (text: string) => (text === '' ? null : wholeNumberOrText(text));
  return {
    code: cell.code,
    nameVi: cell.name_vi,
    nameEn: cell.name_en === '' ? null : cell.name_en,
    credits: count(cell.credits),
    theoryPeriods: period(cell.theory_periods),
    labPeriods: period(cell.lab_periods),
    exercisePeriods: period(cell.exercise_periods),
    projectPeriods: period(cell.project_periods),
  };
}

const PERIOD_FIELDS = ['theoryPeriods', 'labPeriods', 'exercisePeriods', 'projectPeriods'] as const;

function withBlankPeriodsKept(dto: CreateCourseDto): CourseValues {
  const values = newCourseValues(dto);
  for (const field of PERIOD_FIELDS) if (dto[field] === null) values[field] = null;
  return values;
}

const columnOf = (property: string): string => CATALOG_COLUMNS[property as 'code' | CourseField] ?? property;

const withoutField = (message: string, field: string): string =>
  [`${field}: `, `${field} `].reduce((text, prefix) => (text.startsWith(prefix) ? text.slice(prefix.length) : text), message);

export const catalogReviewVersion = (revision: string, rows: Pick<CatalogPlanRow, 'code' | 'values' | 'action' | 'impactVersion'>[]): string =>
  reviewHash(revision, CATALOG_FILE, rows.map((row) => [row.code, courseValuesInOrder(row.values), row.action, row.impactVersion]));

export const linksReviewVersion = (revision: string, programId: string, curriculumId: string, rows: Omit<LinkPlanRow, 'record'>[]): string =>
  reviewHash(revision, GROUP_LINKS_FILE, programId, curriculumId, rows.map((row) => [row.groupName, row.groupId, row.code, row.action]));

const publicErrors = (errors: RowError[]): ImportRowErrorDto[] => errors.map(({ record, field, rule, values, message }) => ({ record, field, rule, values, message }));

function inFileOrder(errors: RowError[], header: readonly string[]): RowError[] {
  const column = (e: RowError) => (e.field === null ? -1 : header.indexOf(e.field));
  return [...errors].sort((a, b) => a.record - b.record || column(a) - column(b));
}

function summaryOf(rows: { action: Action }[]): ImportSummaryDto {
  const count = (action: Action) => rows.filter((row) => row.action === action).length;
  return { inserts: count('insert'), updates: count('update'), noOps: count('no_op') };
}

function assertReviewed(plan: Plan<unknown>, reviewVersion: string): void {
  if (plan.errors.some((e) => !e.reference)) throw importRejected('The file has errors; correct it and preview it again', publicErrors(plan.errors));
  if (plan.reviewVersion === null || plan.reviewVersion !== reviewVersion) {
    throw conflict(CURRICULUM_ADMIN_ERROR_CODES.impactChanged, 'The file, or the saved data it touches, changed since the preview; preview it again');
  }
}

async function checkedCatalogRows(file: CsvFile<CatalogColumn>, errors: RowError[]): Promise<{ record: number; code: string; values: CourseValues }[]> {
  const valid: { record: number; code: string; values: CourseValues }[] = [];
  const firstRecord = new Map<string, number>();
  for (const row of file.rows) {
    const checked = await checkCatalogRow(row);
    errors.push(...checked.errors);
    if (checked.code === null) continue;
    const first = firstRecord.get(checked.code);
    if (first !== undefined) {
      errors.push(rowError(row.record, 'code', 'duplicateCourse', `${checked.code} is in record ${first} already; a file names a course once`, { codes: [checked.code], record: first }));
      continue;
    }
    firstRecord.set(checked.code, row.record);
    if (checked.values) valid.push({ record: row.record, code: checked.code, values: checked.values });
  }
  return valid;
}

async function cohortLinks(em: EntityManager, curriculumId: string): Promise<CohortLinks> {
  const groups: { id: string; name: string }[] = await em.query('SELECT "id", "name" FROM "requirement_groups" WHERE "curriculum_id" = $1', [curriculumId]);
  const links: { requirement_group_id: string; course_code: string }[] = await em.query(
    `SELECT l."requirement_group_id", l."course_code" FROM "requirement_group_courses" l
     JOIN "requirement_groups" g ON g."id" = l."requirement_group_id" WHERE g."curriculum_id" = $1`,
    [curriculumId],
  );
  return { groupIdOf: new Map(groups.map((g) => [g.name, g.id])), linked: new Set(links.map((l) => `${l.requirement_group_id} ${l.course_code}`)) };
}

const linkError = (record: number, field: GroupLinkColumn, rule: ImportRowRule | ImportColumnRule, message: string, values: ImportRowErrorDto['values'] = {}, reference?: true): RowError => ({
  ...rowError(record, field, rule, message, values),
  ...(reference && { reference }),
});
const referenceError = (record: number, field: GroupLinkColumn, rule: ImportRowRule, message: string, values: ImportRowErrorDto['values']): RowError => linkError(record, field, rule, message, values, true);

function checkedLinkRows(file: CsvFile<GroupLinkColumn>, errors: RowError[]): CheckedLink[] {
  const rows: CheckedLink[] = [];
  const firstRecord = new Map<string, number>();
  for (const { record, values } of file.rows) {
    const groupName = values.requirement_group_name;
    const code = parseCourseCode(values.course_code);
    const shape = [
      ...(groupName === '' ? [linkError(record, 'requirement_group_name', 'isNotEmpty', 'a value is required')] : []),
      ...(code.error !== null ? [linkError(record, 'course_code', 'isCourseCode', code.error, { value: values.course_code })] : []),
    ];
    if (shape.length || code.code === null) {
      errors.push(...shape);
      continue;
    }
    const pair = JSON.stringify([groupName, code.code]);
    const first = firstRecord.get(pair);
    if (first !== undefined) {
      errors.push(linkError(record, 'course_code', 'duplicateLink', `this group and ${code.code} are in record ${first} already; a file names a link once`, { codes: [code.code], record: first }));
      continue;
    }
    firstRecord.set(pair, record);
    rows.push({ record, groupName, code: code.code });
  }
  return rows;
}

@Injectable()
export class CsvImportService {
  private readonly logger = new Logger(CsvImportService.name);

  constructor(
    private readonly writes: AdminWriteService,
    private readonly catalog: CatalogAdminService,
    private readonly curricula: CurriculumAdminService,
  ) {}

  previewCatalog(callerId: string, dto: ImportPreviewRequestDto): Promise<CatalogImportPreviewDto> {
    return this.guarded(async () => catalogPreview(await this.preview(this.catalogFlow(), callerId, dto.csv)));
  }

  confirmCatalog(callerId: string, dto: ImportConfirmRequestDto): Promise<ImportResultDto> {
    return this.guarded(async () => ({ fileType: CATALOG_FILE, summary: await this.confirm(this.catalogFlow(), callerId, dto) }));
  }

  previewLinks(callerId: string, programId: string, curriculumId: string, dto: ImportPreviewRequestDto): Promise<GroupLinkImportPreviewDto> {
    return this.guarded(async () => {
      const plan = await this.preview(this.linksFlow(programId, curriculumId), callerId, dto.csv);
      return {
        fileType: GROUP_LINKS_FILE,
        programId,
        curriculumId,
        rows: plan.rows.map((row) => ({ record: row.record, action: row.action, requirementGroupName: row.groupName, requirementGroupId: row.groupId, courseCode: row.code })),
        errors: publicErrors(plan.errors),
        summary: summaryOf(plan.rows),
        reviewVersion: plan.reviewVersion,
      };
    });
  }

  confirmLinks(callerId: string, programId: string, curriculumId: string, dto: ImportConfirmRequestDto): Promise<ImportResultDto> {
    return this.guarded(async () => ({ fileType: GROUP_LINKS_FILE, summary: await this.confirm(this.linksFlow(programId, curriculumId), callerId, dto) }));
  }

  private preview<C extends string, Row extends { action: Action }>(flow: ImportFlow<C, Row>, callerId: string, csv: string): Promise<Plan<Row>> {
    return this.writes.read(callerId, flow.need, async (em) => {
      await flow.inScope(em);
      return flow.plan(em, readCsv(csv, flow.header));
    });
  }

  private async confirm<C extends string, Row extends { action: Action }>(flow: ImportFlow<C, Row>, callerId: string, dto: ImportConfirmRequestDto): Promise<ImportSummaryDto> {
    await this.writes.read(callerId, flow.need, flow.inScope);
    const file = readCsv(dto.csv, flow.header);
    return this.writes.run(callerId, flow.need, async (em) => {
      await flow.inScope(em);
      const plan = await flow.plan(em, file);
      assertReviewed(plan, dto.reviewVersion);
      for (const row of plan.rows) await flow.save(em, row);
      return summaryOf(plan.rows);
    });
  }

  private catalogFlow(): ImportFlow<CatalogColumn, CatalogPlanRow> {
    return {
      need: CATALOG,
      header: CATALOG_COURSES_HEADER,
      inScope: async () => undefined,
      plan: (em, file) => this.planCatalog(em, file),
      save: async (em, row) => {
        if (row.action === 'insert') await this.catalog.insertCourse(em, row.code, row.values);
        else if (row.change) await this.catalog.saveChange(em, row.code, row.change);
      },
    };
  }

  private linksFlow(programId: string, curriculumId: string): ImportFlow<GroupLinkColumn, LinkPlanRow> {
    return {
      need: { program: programId },
      header: GROUP_LINKS_HEADER,
      inScope: (em) => cohortIn(em, programId, curriculumId),
      plan: (em, file) => this.planLinks(em, programId, curriculumId, file),
      save: async (em, row) => {
        if (row.action === 'insert') await this.curricula.insertLink(em, row.groupId, row.code);
      },
    };
  }

  private async planCatalog(em: EntityManager, file: CsvFile<CatalogColumn>): Promise<Plan<CatalogPlanRow>> {
    const errors: RowError[] = [...file.errors];
    const valid = await checkedCatalogRows(file, errors);
    const saved = new Map<string, Course>();
    if (valid.length) for (const course of await em.getRepository(Course).findBy({ code: In(valid.map((row) => row.code)) })) saved.set(course.code, course);
    const rows: CatalogPlanRow[] = [];
    for (const row of valid) rows.push(await this.catalogPlanRow(em, row, saved.get(row.code) ?? null));
    const reviewVersion = errors.length ? null : catalogReviewVersion(this.validationRevision(), rows);
    return { rows, errors: inFileOrder(errors, CATALOG_COURSES_HEADER), reviewVersion };
  }

  private async catalogPlanRow(em: EntityManager, row: { record: number; code: string; values: CourseValues }, current: Course | null): Promise<CatalogPlanRow> {
    const change = current && courseChange(current, row.values);
    if (!current || !change) return { ...row, action: 'insert', current: null, change: null, affected: [], impactVersion: null };
    if (!change.changed.length) return { ...row, action: 'no_op', current, change: null, affected: [], impactVersion: null };
    const review = await this.catalog.reviewChange(em, row.code, current, change.proposed);
    return { ...row, action: 'update', current, change, affected: review.affected, impactVersion: review.reviewVersion };
  }

  private async planLinks(em: EntityManager, programId: string, curriculumId: string, file: CsvFile<GroupLinkColumn>): Promise<Plan<LinkPlanRow>> {
    const cohort = await cohortLinks(em, curriculumId);
    const errors: RowError[] = [...file.errors];
    const rows: LinkPlanRow[] = [];
    const inCatalog = new Map<string, boolean>();
    for (const link of checkedLinkRows(file, errors)) {
      if (!inCatalog.has(link.code)) inCatalog.set(link.code, await catalogHas(em, link.code));
      const resolved = resolveLink(link, cohort, inCatalog.get(link.code)!);
      if ('errors' in resolved) errors.push(...resolved.errors);
      else rows.push(resolved);
    }
    const reviewVersion = errors.length ? null : linksReviewVersion(this.validationRevision(), programId, curriculumId, rows);
    return { rows, errors: inFileOrder(errors, GROUP_LINKS_HEADER), reviewVersion };
  }

  validationRevision(): string {
    return IMPORT_VALIDATION_REVISION;
  }

  private async guarded<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof HttpException) throw error;
      logFailure(this.logger, 'A CSV import failed and saved nothing', error);
      throw new HttpException({ statusCode: 500, message: 'Internal server error' }, 500);
    }
  }
}

function resolveLink(link: CheckedLink, cohort: CohortLinks, inCatalog: boolean): LinkPlanRow | { errors: RowError[] } {
  const groupId = cohort.groupIdOf.get(link.groupName);
  const references = [
    ...(groupId === undefined
      ? [referenceError(link.record, 'requirement_group_name', 'unknownGroup', 'no requirement group of this cohort has this name; a file does not create groups', { value: link.groupName })]
      : []),
    ...(inCatalog ? [] : [referenceError(link.record, 'course_code', 'notInCatalog', noCatalogCourse(link.code), { codes: [link.code] })]),
  ];
  if (references.length || groupId === undefined) return { errors: references };
  return { ...link, groupId, action: cohort.linked.has(`${groupId} ${link.code}`) ? 'no_op' : 'insert' };
}

function catalogPreview(plan: Plan<CatalogPlanRow>): CatalogImportPreviewDto {
  const course = (code: string, values: CourseValues) => ({ code, ...(Object.fromEntries(COURSE_FIELDS.map((field) => [field, values[field]])) as CourseValues) });
  const affected = new Map<string, AffectedCurriculumDto>();
  for (const row of plan.rows) for (const curriculum of row.affected) affected.set(curriculum.curriculumId, curriculum);
  return {
    fileType: CATALOG_FILE,
    rows: plan.rows.map((row) => ({
      record: row.record,
      action: row.action,
      ...course(row.code, row.values),
      changedFields: row.change?.changed ?? [],
      current: row.action === 'update' && row.current ? course(row.code, row.current) : null,
      affectedCurricula: row.affected,
    })),
    errors: publicErrors(plan.errors),
    summary: summaryOf(plan.rows),
    affectedCurricula: [...affected.values()].sort(
      (a, b) => a.programCode.localeCompare(b.programCode, 'en') || a.cohortYear - b.cohortYear || a.curriculumId.localeCompare(b.curriculumId, 'en'),
    ),
    reviewVersion: plan.reviewVersion,
  };
}
