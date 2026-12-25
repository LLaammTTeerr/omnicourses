import type { DataSource, EntityManager } from 'typeorm';
import { SINGLE_KEY_LOCKS } from '../common/advisory-locks.js';
import { insertSql, type Row } from '../common/insert-sql.js';
import { toTerm } from '../terms/term.js';
import type { CourseRegistrationRule } from './curriculum-rules.js';
import { registrationRuleRow } from './registration-rule-row.js';
import { buildCatalog, type CatalogConflict, conflictText } from './seeds/catalog.js';
import { CATALOG_DECISIONS, CURRICULUM_SEEDS } from './seeds/index.js';
import type { CatalogCourse, CatalogDecision, CurriculumSeed, RegistrationRuleSeed } from './seeds/seed-types.js';

const SEEDED_TABLES = {
  programs: 'programs',
  curriculums: 'curriculums',
  requirement_groups: 'requirement_groups',
  courses: 'courses',
  links: 'requirement_group_courses',
  group_options: 'requirement_group_option_courses',
  combined_minimums: 'combined_minimums',
  overflows: 'requirement_group_overflows',
  prerequisite_lists: 'course_prerequisite_lists',
  prerequisites: 'course_prerequisites',
  registration_rules: 'course_registration_rules',
} as const;
type Seeded = keyof typeof SEEDED_TABLES;
const SHARED_BY_COHORTS: readonly Seeded[] = ['programs', 'courses'];
type Group = CurriculumSeed['groups'][number];

interface SeedReport {
  inserted: Record<Seeded, number>;
  skipped: Record<Seeded, number>;
  keptFromDatabase: CatalogConflict[];
}

const FIELDS_CHECKED_AGAINST_DATABASE = ['name_vi', 'credits'] as const;

export async function seed(dataSource: DataSource): Promise<string[]> {
  const report = await seedCurricula(dataSource, CURRICULUM_SEEDS, CATALOG_DECISIONS);
  return [
    `Inserted: ${JSON.stringify(report.inserted)}`,
    `Already present, left untouched: ${JSON.stringify(report.skipped)}`,
    ...report.keptFromDatabase.map((conflict) => `Warning: the database keeps its own value for a seeded course. ${conflictText(conflict)}`),
  ];
}

export async function seedCurricula(
  dataSource: DataSource,
  seeds: CurriculumSeed[],
  decisions: CatalogDecision[],
): Promise<SeedReport> {
  const catalog = buildCatalog(seeds, decisions);
  const report: SeedReport = { inserted: noRows(), skipped: noRows(), keptFromDatabase: [] };
  await dataSource.transaction(async (em) => {
    await em.query('SELECT pg_advisory_xact_lock($1)', [SINGLE_KEY_LOCKS.adminWrite]);
    report.keptFromDatabase = await differencesFromDatabase(em, catalog);
    const writer = new SeedWriter(em, report);
    const newCohorts = await cohortsNotLoaded(em, seeds);
    report.skipped.curriculums = seeds.length - newCohorts.length;
    await writer.insert('courses', coursesOf(newCohorts, catalog).map((course) => ({ ...course })));
    for (const seed of newCohorts) await insertCurriculum(writer, seed);
  });
  return report;
}

function noRows(): Record<Seeded, number> {
  return Object.fromEntries(Object.keys(SEEDED_TABLES).map((seeded) => [seeded, 0])) as Record<Seeded, number>;
}

class SeedWriter {
  constructor(
    private readonly em: EntityManager,
    private readonly report: SeedReport,
  ) {}

  query(sql: string, parameters: unknown[]): Promise<Row[]> {
    return this.em.query(sql, parameters);
  }

  async insert(seeded: Seeded, rows: readonly Row[]): Promise<Row[]> {
    const unlessShared = SHARED_BY_COHORTS.includes(seeded) ? 'ON CONFLICT (code) DO NOTHING ' : '';
    const inserted = await this.insertInto(SEEDED_TABLES[seeded], rows, `${unlessShared}RETURNING *`);
    this.report.inserted[seeded] += inserted.length;
    this.report.skipped[seeded] += rows.length - inserted.length;
    return inserted;
  }

  async insertOne(seeded: Seeded, row: Row): Promise<string> {
    return idOf(await this.insert(seeded, [row]));
  }

  async insertInto(table: string, [first, ...others]: readonly Row[], tail = ''): Promise<Row[]> {
    return first ? this.query(...insertSql(table, [first, ...others], tail)) : [];
  }
}

const idOf = ([row]: readonly Row[]): string => row!.id as string;

async function cohortsNotLoaded(em: EntityManager, seeds: CurriculumSeed[]): Promise<CurriculumSeed[]> {
  const rows: { code: string; cohort_year: number }[] = await em.query(`SELECT p.code, c.cohort_year FROM curriculums c JOIN programs p ON p.id = c.program_id`);
  const isLoaded = ({ program, curriculum }: CurriculumSeed) => rows.some((row) => row.code === program.code && row.cohort_year === curriculum.cohort_year);
  return seeds.filter((seed) => !isLoaded(seed));
}

function coursesOf(seeds: CurriculumSeed[], catalog: Map<string, CatalogCourse>): CatalogCourse[] {
  const codes = new Set(seeds.flatMap((seed) => seed.groups.flatMap((group) => group.rows.map((row) => row.code))));
  return [...catalog.values()].filter((course) => codes.has(course.code));
}

async function insertCurriculum(writer: SeedWriter, seed: CurriculumSeed): Promise<void> {
  const { cohort_year, code, name_vi, name_en, language, total_credits_min } = seed.curriculum;
  const program_id = await insertOrFindProgram(writer, seed.program);
  const curriculumId = await writer.insertOne('curriculums', { program_id, cohort_year, code, name_vi, name_en, language, total_credits_min, offered: seed.offered });
  const groupIds = await insertGroups(writer, curriculumId, seed.groups);
  const groupId = (name: string): string => {
    const id = groupIds.get(name);
    if (!id) throw new Error(`${code}: no requirement group named "${name}"`);
    return id;
  };
  await insertCombinedMinimums(writer, curriculumId, seed.blocks, groupId);
  await insertOverflows(writer, seed.groups, groupId);
  if (seed.no_prerequisites) await insertPrerequisiteLists(writer, curriculumId, seed.groups, seed.no_prerequisites.except);
  await writer.insert('registration_rules', (seed.registration_rules ?? []).map((rule) => registrationRuleRow(curriculumId, rule.code, registrationRuleOf(rule))));
}

async function insertOrFindProgram(writer: SeedWriter, { code, name_vi, name_en, faculty, training_type }: CurriculumSeed['program']): Promise<string> {
  await writer.insert('programs', [{ code, name_vi, name_en, faculty, training_type }]);
  return idOf(await writer.query(`SELECT id FROM programs WHERE code = $1`, [code]));
}

async function insertGroups(writer: SeedWriter, curriculumId: string, groups: Group[]): Promise<Map<string, string>> {
  const groupIds = new Map<string, string>();
  for (const group of groups) {
    const { name, name_en = null, kind, official_notes, official_notes_en = null, credits_total, credits_total_min } = group;
    const groupId = await writer.insertOne('requirement_groups', { curriculum_id: curriculumId, name, name_en, kind, official_notes, official_notes_en, credits_total, credits_total_min });
    groupIds.set(name, groupId);
    await writer.insert('links', group.rows.map((row) => ({ requirement_group_id: groupId, course_code: row.code, counts_toward_total: row.counts_toward_total, counts_toward_gpa: row.counts_toward_gpa })));
    if (group.options_are_rules) await writer.insert('group_options', optionRows(groupId, group.options ?? []));
  }
  return groupIds;
}

const optionRows = (groupId: string, options: NonNullable<Group['options']>): Row[] =>
  options.flatMap((option, index) => option.codes.map((code) => ({ requirement_group_id: groupId, option_number: index + 1, course_code: code })));

function registrationRuleOf(rule: RegistrationRuleSeed): CourseRegistrationRule {
  const { earliest, accumulated_credits_min: minimum } = rule;
  return {
    earliest: earliest ? { yearOfStudy: earliest.year_of_study, number: earliest.term_number } : null,
    creditMinimum: minimum ? { credits: minimum.credits, from: toTerm(minimum.from.year, minimum.from.term_number) } : null,
    isInternship: rule.is_internship ?? false,
    directlyAfter: rule.directly_after ?? null,
  };
}

async function insertCombinedMinimums(writer: SeedWriter, curriculumId: string, blocks: CurriculumSeed['blocks'], groupId: (name: string) => string): Promise<void> {
  for (const block of blocks.filter((b) => b.at_least)) {
    const minimumId = await writer.insertOne('combined_minimums', { curriculum_id: curriculumId, name: block.name, credits_min: block.credits });
    await writer.insertInto('combined_minimum_groups', block.groups.map((name) => ({ combined_minimum_id: minimumId, requirement_group_id: groupId(name) })));
  }
}

async function insertOverflows(writer: SeedWriter, groups: Group[], groupId: (name: string) => string): Promise<void> {
  const overflowing = groups.filter((g) => g.overflow_to !== undefined);
  await writer.insert('overflows', overflowing.map((group) => ({ from_group_id: groupId(group.name), to_group_id: groupId(group.overflow_to!) })));
}

type PrintedPrerequisites = NonNullable<CurriculumSeed['no_prerequisites']>['except'];

async function insertPrerequisiteLists(writer: SeedWriter, curriculum_id: string, groups: Group[], except: PrintedPrerequisites): Promise<void> {
  const codes = [...new Set(groups.flatMap((g) => g.rows.map((r) => r.code)))];
  const printed = except.filter(({ code }) => codes.includes(code));
  await writer.insert('prerequisite_lists', codes.map((course_code) => ({ curriculum_id, course_code })));
  await writer.insert('prerequisites', printed.flatMap(({ code, requires }) => requires.map((prerequisite_code) => ({ curriculum_id, course_code: code, prerequisite_code }))));
}

async function differencesFromDatabase(em: EntityManager, catalog: Map<string, CatalogCourse>): Promise<CatalogConflict[]> {
  const existing: Pick<CatalogCourse, 'code' | (typeof FIELDS_CHECKED_AGAINST_DATABASE)[number]>[] = await em.query(
    `SELECT code, ${FIELDS_CHECKED_AGAINST_DATABASE.join(', ')} FROM courses WHERE code = ANY($1)`,
    [[...catalog.keys()]],
  );
  const conflicts: CatalogConflict[] = [];
  for (const row of existing) {
    const seeded = catalog.get(row.code)!;
    for (const field of FIELDS_CHECKED_AGAINST_DATABASE) {
      if (row[field] !== seeded[field]) {
        conflicts.push({
          code: row.code,
          field,
          values: [
            { where: 'database', value: row[field] },
            { where: 'seed', value: seeded[field] },
          ],
        });
      }
    }
  }
  return conflicts;
}
