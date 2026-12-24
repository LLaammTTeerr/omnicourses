import type { DataSource, EntityManager } from 'typeorm';
import { SINGLE_KEY_LOCKS } from '../common/advisory-locks.js';
import { buildCatalog, type CatalogConflict, conflictText, seedLabel } from './seeds/catalog.js';
import { CATALOG_DECISIONS, CURRICULUM_SEEDS } from './seeds/index.js';
import type { CatalogCourse, CatalogDecision, CurriculumSeed, RegistrationRuleSeed } from './seeds/seed-types.js';

const SEEDED_TABLES = [
  'programs',
  'curriculums',
  'requirement_groups',
  'courses',
  'links',
  'group_options',
  'combined_minimums',
  'overflows',
  'prerequisite_lists',
  'prerequisites',
  'registration_rules',
] as const;
type SeededTable = (typeof SEEDED_TABLES)[number];
type Query = [sql: string, parameters: unknown[]];
type Group = CurriculumSeed['groups'][number];

interface SeedReport {
  inserted: Record<SeededTable, number>;
  skipped: Record<SeededTable, number>;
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
    await insertCourses(writer, coursesOf(newCohorts, catalog));
    for (const seed of newCohorts) await insertCurriculum(writer, seed);
  });
  return report;
}

function noRows(): Record<SeededTable, number> {
  return Object.fromEntries(SEEDED_TABLES.map((table) => [table, 0])) as Record<SeededTable, number>;
}

class SeedWriter {
  constructor(
    private readonly em: EntityManager,
    readonly report: SeedReport,
  ) {}

  query(...[sql, parameters]: Query): Promise<unknown[]> {
    return this.em.query(sql, parameters);
  }

  async insert(table: SeededTable, ...query: Query): Promise<unknown[]> {
    const rows = await this.query(...query);
    if (rows.length) this.report.inserted[table]++;
    else this.report.skipped[table]++;
    return rows;
  }

  async insertOrFind(table: SeededTable, insert: Query, find: Query): Promise<string> {
    await this.insert(table, ...insert);
    return ((await this.query(...find))[0] as { id: string }).id;
  }
}

async function cohortsNotLoaded(em: EntityManager, seeds: CurriculumSeed[]): Promise<CurriculumSeed[]> {
  const rows: { code: string; cohort_year: number }[] = await em.query(`SELECT p.code, c.cohort_year FROM curriculums c JOIN programs p ON p.id = c.program_id`);
  const loaded = new Set(rows.map((row) => `${row.code} ${row.cohort_year}`));
  return seeds.filter((seed) => !loaded.has(seedLabel(seed)));
}

function coursesOf(seeds: CurriculumSeed[], catalog: Map<string, CatalogCourse>): CatalogCourse[] {
  const codes = new Set(seeds.flatMap((seed) => seed.groups.flatMap((group) => group.rows.map((row) => row.code))));
  return [...catalog.values()].filter((course) => codes.has(course.code));
}

async function insertCourses(writer: SeedWriter, courses: CatalogCourse[]): Promise<void> {
  for (const course of courses) {
    await writer.insert(
      'courses',
      `INSERT INTO courses (code, name_vi, name_en, credits, theory_periods, lab_periods, exercise_periods, project_periods)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (code) DO NOTHING RETURNING code`,
      [
        course.code,
        course.name_vi,
        course.name_en,
        course.credits,
        course.theory_periods,
        course.lab_periods,
        course.exercise_periods,
        course.project_periods,
      ],
    );
  }
}

async function insertCurriculum(writer: SeedWriter, seed: CurriculumSeed): Promise<void> {
  const { program, curriculum } = seed;
  const programId = await writer.insertOrFind(
    'programs',
    [
      `INSERT INTO programs (code, name_vi, name_en, faculty, training_type) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (code) DO NOTHING RETURNING id`,
      [program.code, program.name_vi, program.name_en, program.faculty, program.training_type],
    ],
    [`SELECT id FROM programs WHERE code = $1`, [program.code]],
  );
  const curriculumId = await writer.insertOrFind(
    'curriculums',
    [
      `INSERT INTO curriculums (program_id, cohort_year, code, name_vi, name_en, language, total_credits_min, offered)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (program_id, cohort_year) DO NOTHING RETURNING id`,
      [programId, curriculum.cohort_year, curriculum.code, curriculum.name_vi, curriculum.name_en, curriculum.language, curriculum.total_credits_min, seed.offered],
    ],
    [`SELECT id FROM curriculums WHERE program_id = $1 AND cohort_year = $2`, [programId, curriculum.cohort_year]],
  );
  const groupIds = await insertGroups(writer, curriculumId, seed.groups);
  const groupId = (name: string): string => {
    const id = groupIds.get(name);
    if (!id) throw new Error(`${curriculum.code}: no requirement group named "${name}"`);
    return id;
  };
  await insertCombinedMinimums(writer, curriculumId, seed.blocks, groupId);
  await insertOverflows(writer, seed.groups, groupId);
  if (seed.no_prerequisites) await insertPrerequisiteLists(writer, curriculumId, seed.groups, seed.no_prerequisites.except);
  await insertRegistrationRules(writer, curriculumId, seed.registration_rules ?? []);
}

async function insertGroups(writer: SeedWriter, curriculumId: string, groups: Group[]): Promise<Map<string, string>> {
  const groupIds = new Map<string, string>();
  for (const group of groups) {
    const groupId = await writer.insertOrFind(
      'requirement_groups',
      [
        `INSERT INTO requirement_groups (curriculum_id, name, name_en, kind, official_notes, official_notes_en, credits_total, credits_total_min)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (curriculum_id, name) DO NOTHING RETURNING id`,
        [curriculumId, group.name, group.name_en ?? null, group.kind, group.official_notes, group.official_notes_en ?? null, group.credits_total, group.credits_total_min],
      ],
      [`SELECT id FROM requirement_groups WHERE curriculum_id = $1 AND name = $2`, [curriculumId, group.name]],
    );
    groupIds.set(group.name, groupId);
    await insertGroupCourses(writer, groupId, group);
    if (group.options_are_rules) await insertGroupOptions(writer, groupId, group);
  }
  return groupIds;
}

async function insertGroupCourses(writer: SeedWriter, groupId: string, group: Group): Promise<void> {
  for (const row of group.rows) {
    await writer.insert(
      'links',
      `INSERT INTO requirement_group_courses (requirement_group_id, course_code, counts_toward_total, counts_toward_gpa)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (requirement_group_id, course_code) DO NOTHING RETURNING course_code`,
      [groupId, row.code, row.counts_toward_total, row.counts_toward_gpa],
    );
  }
}

async function insertGroupOptions(writer: SeedWriter, groupId: string, group: Group): Promise<void> {
  for (const [index, option] of (group.options ?? []).entries()) {
    for (const code of option.codes) {
      await writer.insert(
        'group_options',
        `INSERT INTO requirement_group_option_courses (requirement_group_id, option_number, course_code) VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING RETURNING course_code`,
        [groupId, index + 1, code],
      );
    }
  }
}

async function insertRegistrationRules(writer: SeedWriter, curriculumId: string, rules: RegistrationRuleSeed[]): Promise<void> {
  for (const rule of rules) {
    const minimum = rule.accumulated_credits_min;
    await writer.insert(
      'registration_rules',
      `INSERT INTO course_registration_rules (curriculum_id, course_code, earliest_year_of_study, earliest_term_number,
         accumulated_credits_min, credits_min_from_year, credits_min_from_term_number, is_internship, directly_after_course_code)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (curriculum_id, course_code) DO NOTHING RETURNING course_code`,
      [
        curriculumId,
        rule.code,
        rule.earliest?.year_of_study ?? null,
        rule.earliest?.term_number ?? null,
        minimum?.credits ?? null,
        minimum?.from.year ?? null,
        minimum?.from.term_number ?? null,
        rule.is_internship ?? false,
        rule.directly_after ?? null,
      ],
    );
  }
}

async function insertCombinedMinimums(writer: SeedWriter, curriculumId: string, blocks: CurriculumSeed['blocks'], groupId: (name: string) => string): Promise<void> {
  for (const block of blocks.filter((b) => b.at_least)) {
    const minimumId = await writer.insertOrFind(
      'combined_minimums',
      [
        `INSERT INTO combined_minimums (curriculum_id, name, credits_min) VALUES ($1, $2, $3)
         ON CONFLICT (curriculum_id, name) DO NOTHING RETURNING id`,
        [curriculumId, block.name, block.credits],
      ],
      [`SELECT id FROM combined_minimums WHERE curriculum_id = $1 AND name = $2`, [curriculumId, block.name]],
    );
    for (const name of block.groups) {
      await writer.query(
        `INSERT INTO combined_minimum_groups (combined_minimum_id, requirement_group_id) VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [minimumId, groupId(name)],
      );
    }
  }
}

async function insertOverflows(writer: SeedWriter, groups: Group[], groupId: (name: string) => string): Promise<void> {
  for (const group of groups.filter((g) => g.overflow_to !== undefined)) {
    await writer.insert(
      'overflows',
      `INSERT INTO requirement_group_overflows (from_group_id, to_group_id) VALUES ($1, $2)
       ON CONFLICT (from_group_id) DO NOTHING RETURNING from_group_id`,
      [groupId(group.name), groupId(group.overflow_to!)],
    );
  }
}

type PrintedPrerequisites = NonNullable<CurriculumSeed['no_prerequisites']>['except'];

async function insertPrerequisiteLists(writer: SeedWriter, curriculumId: string, groups: Group[], except: PrintedPrerequisites): Promise<void> {
  const printed = new Map(except.map((e) => [e.code, e.requires]));
  for (const code of new Set(groups.flatMap((g) => g.rows.map((r) => r.code)))) {
    const list = await writer.insert(
      'prerequisite_lists',
      `INSERT INTO course_prerequisite_lists (curriculum_id, course_code) VALUES ($1, $2)
       ON CONFLICT (curriculum_id, course_code) DO NOTHING RETURNING course_code`,
      [curriculumId, code],
    );
    for (const prerequisite of printed.get(code) ?? []) {
      if (!list.length) {
        writer.report.skipped.prerequisites++;
        continue;
      }
      await writer.insert(
        'prerequisites',
        `INSERT INTO course_prerequisites (curriculum_id, course_code, prerequisite_code) VALUES ($1, $2, $3) RETURNING course_code`,
        [curriculumId, code, prerequisite],
      );
    }
  }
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
