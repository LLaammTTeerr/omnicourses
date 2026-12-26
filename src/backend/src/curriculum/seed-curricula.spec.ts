import { type DataSource, getMetadataArgsStorage } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import './curriculum.module.js';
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

describe('seedCurricula', async () => {
  it.each([...(await insertedColumns())])('names every column of %s', (table, named) => {
    const entity = getMetadataArgsStorage().tables.find(({ name }) => name === table)!.target;
    const columns = getMetadataArgsStorage().filterColumns(entity).map(({ options, propertyName }) => options.name ?? propertyName);
    const unnamed = columns.filter((column) => ![...named, ...LEFT_TO_THE_DATABASE].includes(column));
    expect(unnamed.filter((column) => !NEVER_PRINTED.includes(`${table}.${column}`))).toEqual([]);
  });
});
