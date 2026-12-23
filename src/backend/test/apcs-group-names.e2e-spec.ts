import { describe, expect, it } from 'vitest';
import type { DataSource } from 'typeorm';
import { seedCurricula } from '../src/curriculum/seed-curricula.js';
import { CATALOG_DECISIONS, CURRICULUM_SEEDS } from '../src/curriculum/seeds/index.js';
import type { CurriculumSeed } from '../src/curriculum/seeds/seed-types.js';
import { AddRequirementGroupEnglishTexts1796400000000, APCS_GROUPS_RENAMED_TO_2026_NAMES } from '../src/database/migrations/1796400000000-add-requirement-group-english-texts.js';
import { privateSchema } from './support/schema.js';

const NAME_BEFORE = new Map<string, string>(APCS_GROUPS_RENAMED_TO_2026_NAMES.map((g) => [g.name, g.before]));
const NOTES_BEFORE: [string, string][] = [
  ['Khoa học máy tính (A)', 'Computer Science (A)'],
  ['Toán học (B)', 'Math (B)'],
  ['Khoa học máy tính (C)', 'Computer Science (C)'],
];
const RENAMED_CURRICULA = ['APCS2024', 'APCS2025'];

const before = (name: string): string => NAME_BEFORE.get(name) ?? name;
const notesBefore = (notes: string | null): string | null => (notes === null ? null : NOTES_BEFORE.reduce((text, [now, was]) => text.replaceAll(now, was), notes));

function asSeededBefore(seed: CurriculumSeed): CurriculumSeed {
  const program = seed.program.code === 'APCS' ? { ...seed.program, name_en: null } : seed.program;
  if (!RENAMED_CURRICULA.includes(seed.curriculum.code)) return { ...seed, program };
  return {
    ...seed,
    program,
    curriculum: { ...seed.curriculum, name_en: null },
    blocks: seed.blocks.map((block) => ({ ...block, groups: block.groups.map(before) })),
    groups: seed.groups.map(({ name_en: _nameEn, official_notes_en: _notesEn, ...group }) => ({
      ...group,
      name: before(group.name),
      official_notes: notesBefore(group.official_notes),
      ...(group.overflow_to === undefined ? {} : { overflow_to: before(group.overflow_to) }),
    })),
  };
}

const groupsWith = (englishColumns: string) => `
  SELECT c.code, g.name, ${englishColumns} g.kind, g.official_notes, g.credits_total, g.credits_total_min,
         array_agg(l.course_code ORDER BY l.course_code COLLATE "C") AS courses
  FROM requirement_groups g JOIN curriculums c ON c.id = g.curriculum_id
  LEFT JOIN requirement_group_courses l ON l.requirement_group_id = g.id
  GROUP BY c.code, g.id ORDER BY c.code COLLATE "C", g.name COLLATE "C"`;
const GROUPS = groupsWith('g.name_en, g.official_notes_en,');
const GROUPS_WITHOUT_ENGLISH = groupsWith('');
const RULES = `
  SELECT c.code, f.name AS from_group, t.name AS to_group FROM requirement_group_overflows o
  JOIN requirement_groups f ON f.id = o.from_group_id JOIN requirement_groups t ON t.id = o.to_group_id JOIN curriculums c ON c.id = f.curriculum_id
  UNION ALL
  SELECT c.code, m.name, g.name FROM combined_minimum_groups mg
  JOIN combined_minimums m ON m.id = mg.combined_minimum_id JOIN requirement_groups g ON g.id = mg.requirement_group_id JOIN curriculums c ON c.id = m.curriculum_id
  UNION ALL
  SELECT c.code, g.name, o.option_number || ':' || o.course_code FROM requirement_group_option_courses o
  JOIN requirement_groups g ON g.id = o.requirement_group_id JOIN curriculums c ON c.id = g.curriculum_id
  ORDER BY 1, 2, 3`;
const TITLES = `
  SELECT p.code AS program, p.name_en AS program_en, c.code, c.name_en FROM curriculums c JOIN programs p ON p.id = c.program_id
  ORDER BY c.code COLLATE "C"`;

async function snapshot(dataSource: DataSource) {
  return { groups: await dataSource.query(GROUPS), rules: await dataSource.query(RULES), titles: await dataSource.query(TITLES) };
}

async function groupIds(dataSource: DataSource): Promise<string[]> {
  return ((await dataSource.query(`SELECT id FROM requirement_groups ORDER BY id`)) as { id: string }[]).map((row) => row.id);
}

async function migrateLastStepAgain(dataSource: DataSource): Promise<void> {
  const migration = new AddRequirementGroupEnglishTexts1796400000000();
  const runner = dataSource.createQueryRunner();
  try {
    await migration.down(runner);
    await migration.up(runner);
  } finally {
    await runner.release();
  }
}

describe('APCS 2024 and 2025 group names on a database seeded with the names before #747', () => {
  it('renames each group in place, with its English name and notes, so the next seed adds no group and leaves no orphan', async () => {
    const fresh = await privateSchema('apcs_names_fresh');
    const deployed = await privateSchema('apcs_names_deployed');
    try {
      await seedCurricula(fresh.dataSource, CURRICULUM_SEEDS, CATALOG_DECISIONS);
      await seedCurricula(deployed.dataSource, CURRICULUM_SEEDS.map(asSeededBefore), CATALOG_DECISIONS);
      const seededBefore = await snapshot(deployed.dataSource);
      expect(seededBefore.groups.map((g: { name: string }) => g.name)).toEqual(expect.arrayContaining(['Kiến thức Math', 'Tự chọn Computer Science (C)']));
      const idsBefore = await groupIds(deployed.dataSource);

      await migrateLastStepAgain(deployed.dataSource);
      const report = await seedCurricula(deployed.dataSource, CURRICULUM_SEEDS, CATALOG_DECISIONS);

      expect(report.inserted).toMatchObject({ requirement_groups: 0, links: 0, overflows: 0, combined_minimums: 0, group_options: 0 });
      expect(await groupIds(deployed.dataSource)).toEqual(idsBefore);
      expect(await snapshot(deployed.dataSource)).toEqual(await snapshot(fresh.dataSource));
    } finally {
      await fresh.drop();
      await deployed.drop();
    }
  });

  it('puts the names before #747 back when the migration is undone', async () => {
    const fresh = await privateSchema('apcs_names_undo');
    const seededBefore = await privateSchema('apcs_names_before');
    try {
      await seedCurricula(fresh.dataSource, CURRICULUM_SEEDS, CATALOG_DECISIONS);
      await seedCurricula(seededBefore.dataSource, CURRICULUM_SEEDS.map(asSeededBefore), CATALOG_DECISIONS);
      const runner = fresh.dataSource.createQueryRunner();
      try {
        await new AddRequirementGroupEnglishTexts1796400000000().down(runner);
      } finally {
        await runner.release();
      }
      expect(await fresh.dataSource.query(GROUPS_WITHOUT_ENGLISH)).toEqual(await seededBefore.dataSource.query(GROUPS_WITHOUT_ENGLISH));
      expect(await fresh.dataSource.query(TITLES)).toEqual(await seededBefore.dataSource.query(TITLES));
    } finally {
      await fresh.drop();
      await seededBefore.drop();
    }
  });
});
