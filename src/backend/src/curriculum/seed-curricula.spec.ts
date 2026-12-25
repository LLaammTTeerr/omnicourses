import { type DataSource, getMetadataArgsStorage } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { CombinedMinimum } from './combined-minimum.entity.js';
import { CourseRegistrationRule } from './course-rules.entities.js';
import { Course } from './course.entity.js';
import { Curriculum } from './curriculum.entity.js';
import { Program } from './program.entity.js';
import { RequirementGroup, RequirementGroupCourse } from './requirement-group.entity.js';
import { seedCurricula } from './seed-curricula.js';
import { CATALOG_DECISIONS, CURRICULUM_SEEDS } from './seeds/index.js';

const LEFT_TO_THE_DATABASE = ['id', 'created_at', 'updated_at'];
const NEVER_PRINTED = ['combined_minimums.official_notes'];
const INSERT = /^INSERT INTO "(\w+)" \(([^)]+)\)/;

async function insertedColumns(): Promise<Map<string, string[]>> {
  const columns = new Map<string, string[]>();
  const query = vi.fn(async (sql: string) => {
    const [, table, names] = INSERT.exec(sql) ?? [];
    if (table) columns.set(table, names!.replaceAll('"', '').split(', '));
    return sql.includes('SELECT id FROM programs') || table ? [{ id: 'saved' }] : [];
  });
  const dataSource = { transaction: (work: (em: unknown) => Promise<void>) => work({ query }) } as unknown as DataSource;
  await seedCurricula(dataSource, CURRICULUM_SEEDS, CATALOG_DECISIONS);
  return columns;
}

describe('seedCurricula', () => {
  it.each([Program, Curriculum, RequirementGroup, RequirementGroupCourse, Course, CombinedMinimum, CourseRegistrationRule])('names every column of %o', async (entity) => {
    const table = getMetadataArgsStorage().tables.find(({ target }) => target === entity)!.name!;
    const columns = getMetadataArgsStorage().filterColumns(entity).map(({ options, propertyName }) => options.name ?? propertyName);
    const named = [...(await insertedColumns()).get(table)!, ...LEFT_TO_THE_DATABASE];
    expect(columns.filter((column) => !named.includes(column) && !NEVER_PRINTED.includes(`${table}.${column}`))).toEqual([]);
  });
});
