import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DataSource } from 'typeorm';
import { CATALOG_DECISIONS, CURRICULUM_SEEDS } from '../src/curriculum/seeds/index.js';
import { AddAuditRulesToCurriculum1794300000000 } from '../src/database/migrations/1794300000000-add-audit-rules-to-curriculum.js';
import { AddCourseRegistrationRuleDirectlyAfter1796200000000 } from '../src/database/migrations/1796200000000-add-course-registration-rule-directly-after.js';
import { AddCurriculumsOffered1796300000000 } from '../src/database/migrations/1796300000000-add-curriculums-offered.js';
import { seed, seedCurricula } from '../src/curriculum/seed-curricula.js';
import { privateSchema } from './support/schema.js';

const TABLES = [
  'programs',
  'curriculums',
  'requirement_groups',
  'courses',
  'requirement_group_courses',
  'combined_minimums',
  'combined_minimum_groups',
  'requirement_group_overflows',
  'course_prerequisite_lists',
  'course_prerequisites',
  'course_offering_terms',
  'requirement_group_option_courses',
  'course_registration_rules',
] as const;

async function counts(dataSource: DataSource): Promise<Record<string, number>> {
  const result: Record<string, number> = {};
  for (const table of TABLES) {
    result[table] = Number((await dataSource.query(`SELECT count(*)::int AS n FROM ${table}`))[0].n);
  }
  return result;
}

const CLC_NOT_COUNTED = ['BAA00021', 'BAA00022', 'BAA00030'];
const EXPECTED_AUDIT_RULES = {
  programs: [
    { code: 'APCS', training_type: 'advanced' },
    ...CURRICULUM_SEEDS.filter((s) => s.program.code !== 'APCS').map((s) => ({ code: s.program.code, training_type: 'high_quality' })),
  ].sort((a, b) => (a.code < b.code ? -1 : 1)),
  notCounted: CURRICULUM_SEEDS.flatMap((s) => CLC_NOT_COUNTED.map((code) => ({ curriculum: s.curriculum.code, course_code: code })))
    .sort((a, b) => (a.curriculum !== b.curriculum ? (a.curriculum < b.curriculum ? -1 : 1) : a.course_code < b.course_code ? -1 : 1)),
  overflows: [
    ...['APCS2024', 'APCS2025'].map((curriculum) => ({
      curriculum,
      from_group: 'Khoa học máy tính (A) - Kiến thức tự chọn',
      to_group: 'Khoa học máy tính (C) - Kiến thức tự chọn',
    })),
    ...['Khoa học máy tính - Kiến thức tự chọn', 'Toán học - Kiến thức tự chọn'].map((from_group) => ({
      curriculum: 'APCS2026',
      from_group,
      to_group: 'Khoa học máy tính - Kiến thức tự chọn tự do',
    })),
  ],
  minimums: ['APCS2024', 'APCS2025'].map((curriculum) => ({
    curriculum,
    name: 'Kiến thức tự chọn',
    credits_min: 43,
    groups: ['Khoa học máy tính (C) - Kiến thức tự chọn', 'Toán học (B) - Kiến thức tự chọn'],
  })),
};

const DECIDED_APCS_SEEDS = CURRICULUM_SEEDS.filter((s) => s.no_prerequisites);
const APCS_OPTION_ROWS_PER_CURRICULUM = 3;
const APCS_RULE_ROWS_PER_CURRICULUM = 4;
const SEEDED_GROUPS = CURRICULUM_SEEDS.flatMap((s) => s.groups);
const AT_LEAST_BLOCKS = CURRICULUM_SEEDS.flatMap((s) => s.blocks.filter((b) => b.at_least));

const FIRST_LOAD_ROWS = {
  programs: new Set(CURRICULUM_SEEDS.map((s) => s.program.code)).size,
  curriculums: CURRICULUM_SEEDS.length,
  requirement_groups: SEEDED_GROUPS.length,
  courses: new Set(SEEDED_GROUPS.flatMap((g) => g.rows.map((r) => r.code))).size,
  requirement_group_courses: SEEDED_GROUPS.flatMap((g) => g.rows).length,
  combined_minimums: AT_LEAST_BLOCKS.length,
  combined_minimum_groups: AT_LEAST_BLOCKS.flatMap((b) => b.groups).length,
  requirement_group_overflows: SEEDED_GROUPS.filter((g) => g.overflow_to !== undefined).length,
  course_prerequisite_lists: DECIDED_APCS_SEEDS.flatMap((s) => [...new Set(s.groups.flatMap((g) => g.rows.map((r) => r.code)))]).length,
  course_prerequisites: DECIDED_APCS_SEEDS.flatMap((s) => s.no_prerequisites!.except.flatMap((e) => e.requires)).length,
  course_offering_terms: 0,
  requirement_group_option_courses: APCS_OPTION_ROWS_PER_CURRICULUM * DECIDED_APCS_SEEDS.length,
  course_registration_rules: APCS_RULE_ROWS_PER_CURRICULUM * DECIDED_APCS_SEEDS.length,
};

const FIRST_LOAD_INSERTED = {
  programs: FIRST_LOAD_ROWS.programs,
  curriculums: FIRST_LOAD_ROWS.curriculums,
  requirement_groups: FIRST_LOAD_ROWS.requirement_groups,
  courses: FIRST_LOAD_ROWS.courses,
  links: FIRST_LOAD_ROWS.requirement_group_courses,
  group_options: FIRST_LOAD_ROWS.requirement_group_option_courses,
  combined_minimums: FIRST_LOAD_ROWS.combined_minimums,
  overflows: FIRST_LOAD_ROWS.requirement_group_overflows,
  prerequisite_lists: FIRST_LOAD_ROWS.course_prerequisite_lists,
  prerequisites: FIRST_LOAD_ROWS.course_prerequisites,
  registration_rules: FIRST_LOAD_ROWS.course_registration_rules,
};

async function recordedPrerequisiteLists(dataSource: DataSource): Promise<Record<string, number>> {
  const rows: { code: string; n: number }[] = await dataSource.query(
    `SELECT c.code, count(l.course_code)::int AS n FROM curriculums c
     LEFT JOIN course_prerequisite_lists l ON l.curriculum_id = c.id GROUP BY c.code`,
  );
  return Object.fromEntries(rows.map((r) => [r.code, r.n]));
}

async function auditRules(dataSource: DataSource) {
  const curricula = CURRICULUM_SEEDS.map((s) => s.curriculum.code);
  return {
    programs: await dataSource.query(
      `SELECT code, training_type FROM programs WHERE code = ANY($1) ORDER BY code COLLATE "C"`,
      [CURRICULUM_SEEDS.map((s) => s.program.code)],
    ),
    notCounted: await dataSource.query(
      `SELECT c.code AS curriculum, l.course_code FROM requirement_group_courses l
       JOIN requirement_groups g ON g.id = l.requirement_group_id JOIN curriculums c ON c.id = g.curriculum_id
       WHERE c.code = ANY($1) AND (NOT l.counts_toward_total OR NOT l.counts_toward_gpa)
       ORDER BY c.code COLLATE "C", l.course_code COLLATE "C"`,
      [curricula],
    ),
    overflows: await dataSource.query(
      `SELECT c.code AS curriculum, f.name AS from_group, t.name AS to_group FROM requirement_group_overflows o
       JOIN requirement_groups f ON f.id = o.from_group_id JOIN requirement_groups t ON t.id = o.to_group_id
       JOIN curriculums c ON c.id = f.curriculum_id WHERE c.code = ANY($1) ORDER BY c.code COLLATE "C", f.name COLLATE "C"`,
      [curricula],
    ),
    minimums: await dataSource.query(
      `SELECT c.code AS curriculum, m.name, m.credits_min,
              array_agg(g.name ORDER BY g.name COLLATE "C") AS groups
       FROM combined_minimums m JOIN curriculums c ON c.id = m.curriculum_id
       JOIN combined_minimum_groups mg ON mg.combined_minimum_id = m.id JOIN requirement_groups g ON g.id = mg.requirement_group_id
       WHERE c.code = ANY($1) GROUP BY c.code, m.id ORDER BY c.code COLLATE "C"`,
      [curricula],
    ),
  };
}

describe('db:seed', () => {
  let schema: string;
  let dataSource: DataSource;
  let drop: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    ({ schema, dataSource, drop } = await privateSchema('seed_e2e'));
  });

  afterAll(async () => {
    await drop?.();
  });

  it('migrates into its own empty schema', async () => {
    const [{ current_schema }] = await dataSource.query(`SELECT current_schema()`);
    expect(current_schema).toBe(schema);
    expect(Object.values(await counts(dataSource))).toEqual(TABLES.map(() => 0));
  });

  it('loads every curriculum, then loads nothing more when run again', async () => {
    expect(DECIDED_APCS_SEEDS.map((s) => s.curriculum.code)).toEqual(['APCS2024', 'APCS2025']);
    expect([FIRST_LOAD_ROWS.combined_minimums, FIRST_LOAD_ROWS.combined_minimum_groups, FIRST_LOAD_ROWS.requirement_group_overflows]).toEqual([2, 4, 4]);
    expect(FIRST_LOAD_ROWS.course_prerequisite_lists).toBeGreaterThan(0);
    expect(FIRST_LOAD_ROWS.course_prerequisites).toBe(2);

    const first = await seedCurricula(dataSource, CURRICULUM_SEEDS, CATALOG_DECISIONS);
    const afterFirst = await counts(dataSource);
    expect(afterFirst).toEqual(FIRST_LOAD_ROWS);
    expect(first.inserted).toEqual(FIRST_LOAD_INSERTED);

    const second = await seedCurricula(dataSource, CURRICULUM_SEEDS, CATALOG_DECISIONS);
    expect(await counts(dataSource)).toEqual(afterFirst);
    expect(second.inserted).toEqual({
      programs: 0,
      curriculums: 0,
      requirement_groups: 0,
      courses: 0,
      links: 0,
      group_options: 0,
      combined_minimums: 0,
      overflows: 0,
      prerequisite_lists: 0,
      prerequisites: 0,
      registration_rules: 0,
    });
    expect(second.skipped.group_options).toBe(FIRST_LOAD_ROWS.requirement_group_option_courses);
    expect(second.skipped.registration_rules).toBe(FIRST_LOAD_ROWS.course_registration_rules);
    expect(second.skipped.prerequisite_lists).toBe(FIRST_LOAD_ROWS.course_prerequisite_lists);
    expect(second.skipped.prerequisites).toBe(FIRST_LOAD_ROWS.course_prerequisites);
  });

  it('writes the printed totals and the decided catalog values', async () => {
    const [apcs2024] = await dataSource.query(
      `SELECT c.total_credits_min FROM curriculums c JOIN programs p ON p.id = c.program_id
       WHERE p.code = 'APCS' AND c.cohort_year = 2024`,
    );
    expect(apcs2024.total_credits_min).toBe(163);

    const [cm102] = await dataSource.query(`SELECT name_vi, credits FROM courses WHERE code = 'CM102'`);
    expect(cm102).toEqual({ name_vi: 'Tư duy phản biện', credits: 4 });

    const splitA = await dataSource.query(
      `SELECT g.name, g.kind, g.credits_total, g.credits_total_min, count(l.course_code)::int AS courses
       FROM requirement_groups g
       JOIN curriculums c ON c.id = g.curriculum_id
       LEFT JOIN requirement_group_courses l ON l.requirement_group_id = g.id
       WHERE c.code = 'APCS2024' AND g.name LIKE 'Khoa học máy tính (A)%'
       GROUP BY g.id ORDER BY g.name`,
    );
    expect(splitA).toEqual([
      { name: 'Khoa học máy tính (A) - Kiến thức bắt buộc', kind: 'compulsory', credits_total: 40, credits_total_min: null, courses: 10 },
      { name: 'Khoa học máy tính (A) - Kiến thức tự chọn', kind: 'elective', credits_total: null, credits_total_min: 16, courses: 6 },
    ]);
  });

  it('writes the rules the degree audit reads (ADR 0013)', async () => {
    expect(await dataSource.query(`SELECT code, training_type FROM programs WHERE code IN ('APCS', 'CNTT-TCTA-KHMT') ORDER BY code`)).toEqual([
      { code: 'APCS', training_type: 'advanced' },
      { code: 'CNTT-TCTA-KHMT', training_type: 'high_quality' },
    ]);
    expect(await auditRules(dataSource)).toEqual(EXPECTED_AUDIT_RULES);
  });

  it('migration 1794300000000 sets the same rules on rows seeded before it existed', async () => {
    const SEEDED_AFTER_IT = ['APCS2026'];
    await dataSource.query('DELETE FROM curriculums WHERE code = ANY($1)', [SEEDED_AFTER_IT]);
    const migration = new AddAuditRulesToCurriculum1794300000000();
    const runner = dataSource.createQueryRunner();
    try {
      await migration.down(runner);
      await migration.up(runner);
    } finally {
      await runner.release();
    }
    const rules = await auditRules(dataSource);
    expect(rules.programs).toEqual(EXPECTED_AUDIT_RULES.programs);
    expect(rules.notCounted).toEqual(EXPECTED_AUDIT_RULES.notCounted.filter((row) => !SEEDED_AFTER_IT.includes(row.curriculum)));
    expect(rules.overflows).toEqual([]);
    await seedCurricula(dataSource, CURRICULUM_SEEDS, CATALOG_DECISIONS);
    expect(await auditRules(dataSource)).toEqual(EXPECTED_AUDIT_RULES);
  });

  it('records the prerequisites of every APCS 2024 and 2025 course (none, or CS469 for CS470), and nothing for APCS 2026 or CLC', async () => {
    const recorded = await recordedPrerequisiteLists(dataSource);
    for (const seed of CURRICULUM_SEEDS) {
      const courses = new Set(seed.groups.flatMap((g) => g.rows.map((r) => r.code))).size;
      expect(recorded[seed.curriculum.code], seed.curriculum.code).toBe(seed.no_prerequisites ? courses : 0);
    }
    expect(Object.keys(recorded).filter((code) => recorded[code]! > 0).sort()).toEqual(['APCS2024', 'APCS2025']);
    const missing = await dataSource.query(
      `SELECT c.code, l.course_code FROM requirement_group_courses l
       JOIN requirement_groups g ON g.id = l.requirement_group_id JOIN curriculums c ON c.id = g.curriculum_id
       WHERE c.code IN ('APCS2024', 'APCS2025') AND NOT EXISTS (
         SELECT 1 FROM course_prerequisite_lists p WHERE p.curriculum_id = c.id AND p.course_code = l.course_code)`,
    );
    expect(missing).toEqual([]);
  });

  it('records CS469 as the one prerequisite of CS470 in APCS 2024 and 2025, and none for any other course', async () => {
    const SEEDED = `SELECT c.code, p.course_code, p.prerequisite_code FROM course_prerequisites p
                    JOIN curriculums c ON c.id = p.curriculum_id ORDER BY c.code, p.course_code, p.prerequisite_code`;
    expect(await dataSource.query(SEEDED)).toEqual([
      { code: 'APCS2024', course_code: 'CS470', prerequisite_code: 'CS469' },
      { code: 'APCS2025', course_code: 'CS470', prerequisite_code: 'CS469' },
    ]);
  });

  it('records the graduation options and the registration rules of APCS 2024 and 2025 (#449), and none for CLC', async () => {
    const options = await dataSource.query(
      `SELECT c.code, g.name, o.option_number, o.course_code FROM requirement_group_option_courses o
       JOIN requirement_groups g ON g.id = o.requirement_group_id JOIN curriculums c ON c.id = g.curriculum_id
       ORDER BY c.code COLLATE "C", o.option_number, o.course_code COLLATE "C"`,
    );
    const rules = await dataSource.query(
      `SELECT c.code, r.course_code, r.earliest_year_of_study, r.earliest_term_number, r.accumulated_credits_min,
              r.credits_min_from_year, r.credits_min_from_term_number, r.is_internship, r.directly_after_course_code
       FROM course_registration_rules r JOIN curriculums c ON c.id = r.curriculum_id
       ORDER BY c.code COLLATE "C", r.course_code COLLATE "C"`,
    );
    const rule = (course_code: string, year: number | null, term: number | null, credits: number | null, is_internship = false, directly_after_course_code: string | null = null) => ({
      course_code,
      earliest_year_of_study: year,
      earliest_term_number: term,
      accumulated_credits_min: credits,
      credits_min_from_year: credits === null ? null : 2026,
      credits_min_from_term_number: credits === null ? null : 1,
      is_internship,
      directly_after_course_code,
    });
    const perCurriculum = (code: string) => ({
      options: [
        { code, name: 'Kiến thức tốt nghiệp', option_number: 1, course_code: 'CS468' },
        { code, name: 'Kiến thức tốt nghiệp', option_number: 2, course_code: 'CS469' },
        { code, name: 'Kiến thức tốt nghiệp', option_number: 2, course_code: 'CS470' },
      ],
      rules: [rule('CS404', 3, 3, null, true), rule('CS468', 4, 2, 140), rule('CS469', 4, 2, 140), rule('CS470', null, null, 140, false, 'CS469')].map((r) => ({ code, ...r })),
    });
    expect({ options, rules }).toEqual({
      options: ['APCS2024', 'APCS2025'].flatMap((code) => perCurriculum(code).options),
      rules: ['APCS2024', 'APCS2025'].flatMap((code) => perCurriculum(code).rules),
    });
  });

  it('migration 1796200000000 sets CS470 right after CS469 on the APCS 2024 and 2025 rows seeded before it existed, and on no other row (#449)', async () => {
    const DIRECTLY_AFTER = `SELECT c.code, r.course_code, r.directly_after_course_code FROM course_registration_rules r
                            JOIN curriculums c ON c.id = r.curriculum_id ORDER BY c.code COLLATE "C", r.course_code COLLATE "C"`;
    const seeded = await dataSource.query(DIRECTLY_AFTER);
    const migration = new AddCourseRegistrationRuleDirectlyAfter1796200000000();
    const runner = dataSource.createQueryRunner();
    try {
      await migration.down(runner);
      await migration.up(runner);
    } finally {
      await runner.release();
    }
    const migrated = await dataSource.query(DIRECTLY_AFTER);
    expect(migrated.filter((r: { directly_after_course_code: string | null }) => r.directly_after_course_code !== null)).toEqual([
      { code: 'APCS2024', course_code: 'CS470', directly_after_course_code: 'CS469' },
      { code: 'APCS2025', course_code: 'CS470', directly_after_course_code: 'CS469' },
    ]);
    expect(migrated.length).toBeGreaterThan(2);
    expect(migrated).toEqual(seeded);
  });

  it('migration 1796300000000 offers APCS 2024 and 2025, and no other cohort, on rows seeded before it existed (#427)', async () => {
    const OFFERED = `SELECT c.code, c.offered FROM curriculums c ORDER BY c.code COLLATE "C"`;
    const seeded = await dataSource.query(OFFERED);
    const migration = new AddCurriculumsOffered1796300000000();
    const runner = dataSource.createQueryRunner();
    try {
      await migration.down(runner);
      await migration.up(runner);
    } finally {
      await runner.release();
    }
    const migrated: { code: string; offered: boolean }[] = await dataSource.query(OFFERED);
    expect(migrated.filter((r) => r.offered).map((r) => r.code)).toEqual(['APCS2024', 'APCS2025']);
    expect(migrated.length).toBeGreaterThan(2);
    expect(migrated).toEqual(seeded);
  });

  it('fills the graduation options and registration rules in on a database seeded before they existed', async () => {
    const before = {
      options: await dataSource.query(`SELECT * FROM requirement_group_option_courses ORDER BY 1, 2, 3`),
      rules: await dataSource.query(`SELECT curriculum_id, course_code FROM course_registration_rules ORDER BY 1, 2`),
    };
    await dataSource.query(`DELETE FROM requirement_group_option_courses`);
    await dataSource.query(`DELETE FROM course_registration_rules`);

    const report = await seedCurricula(dataSource, CURRICULUM_SEEDS, CATALOG_DECISIONS);
    expect([report.inserted.group_options, report.inserted.registration_rules, report.inserted.links]).toEqual([before.options.length, before.rules.length, 0]);
    expect(await dataSource.query(`SELECT curriculum_id, course_code FROM course_registration_rules ORDER BY 1, 2`)).toEqual(before.rules);
    expect((await dataSource.query(`SELECT * FROM requirement_group_option_courses ORDER BY 1, 2, 3`)).length).toBe(before.options.length);
  });

  it('adds the three APCS 2026 rows a scan mark crosses to a database seeded without them (the next deploy, #427)', async () => {
    const CROSSED_BY_A_SCAN_MARK = ['CS350', 'CS494', 'MTH253'];
    const LINKS = `SELECT g.name, l.course_code, l.counts_toward_total, l.counts_toward_gpa FROM requirement_group_courses l
       JOIN requirement_groups g ON g.id = l.requirement_group_id JOIN curriculums c ON c.id = g.curriculum_id
       WHERE c.code = 'APCS2026' AND l.course_code = ANY($1) ORDER BY l.course_code COLLATE "C"`;
    const seeded = await dataSource.query(LINKS, [CROSSED_BY_A_SCAN_MARK]);
    await dataSource.query(
      `DELETE FROM requirement_group_courses l USING requirement_groups g, curriculums c
       WHERE g.id = l.requirement_group_id AND c.id = g.curriculum_id AND c.code = 'APCS2026' AND l.course_code = ANY($1)`,
      [CROSSED_BY_A_SCAN_MARK],
    );

    const report = await seedCurricula(dataSource, CURRICULUM_SEEDS, CATALOG_DECISIONS);
    expect([report.inserted.links, report.inserted.courses, report.inserted.requirement_groups]).toEqual([3, 0, 0]);
    expect(seeded).toEqual([
      { name: 'Khoa học máy tính - Kiến thức tự chọn', course_code: 'CS350', counts_toward_total: true, counts_toward_gpa: true },
      { name: 'Khoa học máy tính - Kiến thức tự chọn tự do', course_code: 'CS494', counts_toward_total: true, counts_toward_gpa: true },
      { name: 'Toán học - Kiến thức tự chọn', course_code: 'MTH253', counts_toward_total: true, counts_toward_gpa: true },
    ]);
    expect(await dataSource.query(LINKS, [CROSSED_BY_A_SCAN_MARK])).toEqual(seeded);
  });

  it('fills the records in on a database seeded before they existed (the next deploy), and keeps what an administrator entered', async () => {
    const before = await recordedPrerequisiteLists(dataSource);
    await dataSource.query(`DELETE FROM course_prerequisite_lists`);
    const [{ id: apcs2024 }] = await dataSource.query(`SELECT id FROM curriculums WHERE code = 'APCS2024'`);
    await dataSource.query(`INSERT INTO course_prerequisite_lists (curriculum_id, course_code) VALUES ($1, 'CS163')`, [apcs2024]);
    await dataSource.query(`INSERT INTO course_prerequisites (curriculum_id, course_code, prerequisite_code) VALUES ($1, 'CS163', 'CS160')`, [apcs2024]);

    const report = await seedCurricula(dataSource, CURRICULUM_SEEDS, CATALOG_DECISIONS);
    expect(await recordedPrerequisiteLists(dataSource)).toEqual(before);
    expect([report.inserted.prerequisite_lists, report.skipped.prerequisite_lists]).toEqual([before.APCS2024! + before.APCS2025! - 1, 1]);
    expect(report.inserted.links).toBe(0);
    expect([report.inserted.prerequisites, report.skipped.prerequisites]).toEqual([2, 0]);
    expect(
      await dataSource.query(
        `SELECT c.code, p.course_code, p.prerequisite_code FROM course_prerequisites p JOIN curriculums c ON c.id = p.curriculum_id ORDER BY 1, 2`,
      ),
    ).toEqual([
      { code: 'APCS2024', course_code: 'CS163', prerequisite_code: 'CS160' },
      { code: 'APCS2024', course_code: 'CS470', prerequisite_code: 'CS469' },
      { code: 'APCS2025', course_code: 'CS470', prerequisite_code: 'CS469' },
    ]);
    await dataSource.query(`DELETE FROM course_prerequisites WHERE course_code = 'CS163'`);
  });

  it('leaves an existing list of CS470 as it is: the printed prerequisite comes only with a new list', async () => {
    const [{ id: apcs2025 }] = await dataSource.query(`SELECT id FROM curriculums WHERE code = 'APCS2025'`);
    await dataSource.query(`DELETE FROM course_prerequisites WHERE curriculum_id = $1 AND course_code = 'CS470'`, [apcs2025]);

    const report = await seedCurricula(dataSource, CURRICULUM_SEEDS, CATALOG_DECISIONS);
    expect([report.inserted.prerequisites, report.skipped.prerequisites]).toEqual([0, 2]);
    expect(await dataSource.query(`SELECT course_code FROM course_prerequisites WHERE curriculum_id = $1`, [apcs2025])).toEqual([]);
    await dataSource.query(`INSERT INTO course_prerequisites (curriculum_id, course_code, prerequisite_code) VALUES ($1, 'CS470', 'CS469')`, [apcs2025]);
  });

  it('keeps an admin edit to a group', async () => {
    await dataSource.query(`UPDATE requirement_groups SET official_notes = 'edited by an admin' WHERE name = 'Toán học - Kiến thức bắt buộc'`);
    await seedCurricula(dataSource, CURRICULUM_SEEDS, CATALOG_DECISIONS);
    const notes = await dataSource.query(`SELECT official_notes FROM requirement_groups WHERE name = 'Toán học - Kiến thức bắt buộc'`);
    expect(notes.length).toBeGreaterThan(0);
    expect(notes.every((n: { official_notes: string }) => n.official_notes === 'edited by an admin')).toBe(true);
  });

  it('keeps a catalog maintainer\'s edit to a seeded course and names it in the seed output, so the deploy goes on (#530)', async () => {
    const COURSE = `SELECT name_vi, credits FROM courses WHERE code = 'CS160'`;
    const [seeded] = await dataSource.query(COURSE);
    expect((await seed(dataSource)).filter((line) => line.startsWith('Warning'))).toEqual([]);

    await dataSource.query(`UPDATE courses SET name_vi = 'Renamed', credits = credits + 1 WHERE code = 'CS160'`);
    const lines = await seed(dataSource);
    expect(await dataSource.query(COURSE)).toEqual([{ name_vi: 'Renamed', credits: seeded.credits + 1 }]);
    expect(lines.filter((line) => line.startsWith('Warning'))).toEqual([
      `Warning: the database keeps its own value for a seeded course. CS160.name_vi: "Renamed" (database) vs "${seeded.name_vi}" (seed)`,
      `Warning: the database keeps its own value for a seeded course. CS160.credits: ${seeded.credits + 1} (database) vs ${seeded.credits} (seed)`,
    ]);
    await dataSource.query(`UPDATE courses SET name_vi = $1, credits = $2 WHERE code = 'CS160'`, [seeded.name_vi, seeded.credits]);
  });

  it('rolls back everything when one insert fails', async () => {
    const before = await counts(dataSource);
    const broken = structuredClone(CURRICULUM_SEEDS[CURRICULUM_SEEDS.length - 1]!);
    broken.curriculum.cohort_year = 2099;
    broken.curriculum.code = 'BROKEN2099';
    broken.groups.push({ ...structuredClone(broken.groups[0]!), name: 'Broken group', kind: 'other' as 'elective' });
    await expect(seedCurricula(dataSource, [broken], CATALOG_DECISIONS)).rejects.toThrow(/ck_requirement_groups_kind/);
    expect(await counts(dataSource)).toEqual(before);
  });
});

describe('seed, what db:seed runs for the curricula (e2e)', () => {
  it('loads the shipped curricula into an empty database and prints what it inserted and what it left untouched', async () => {
    const { dataSource, drop } = await privateSchema('seed_cli_e2e');
    try {
      const printed = await seed(dataSource);
      expect(await counts(dataSource)).toEqual(FIRST_LOAD_ROWS);
      expect(printed).toEqual([`Inserted: ${JSON.stringify(FIRST_LOAD_INSERTED)}`, expect.stringMatching(/^Already present, left untouched: \{/)]);
    } finally {
      await drop();
    }
  });
});
